var WEATHER_POLL_MINUTES = 30;

var Clay = require('@rebble/clay');
var clayConfig = require('./config');
var clay = new Clay(clayConfig, null, { autoHandleEvents: false });
var messageKeys = require('message_keys');
var nativeCalendar = require('./native-calendar');
var weatherGeneration = 0;
var calendarSubscription = null;
var calendarGeneration = 0;
var calendarStarting = false;

var xhrRequest = function (url, type, callback) {
  var xhr = new XMLHttpRequest();
  xhr.timeout = 15000;
  xhr.onload = function () {
    callback(xhr.status === 200 ? this.responseText : null);
  };
  xhr.onerror = function () { callback(null); };
  xhr.ontimeout = function () { callback(null); };
  xhr.open(type, url);
  xhr.send();
};

// Serialize outgoing AppMessages — weather and calendar sends can otherwise
// race when both fetches resolve at the same time.
var sendQueue = [];
var sending = false;

function drainQueue() {
  if (sending || !sendQueue.length) return;
  sending = true;
  var item = sendQueue.shift();
  Pebble.sendAppMessage(item.msg,
    function () {
      console.log(item.label + ' sent successfully');
      sending = false;
      drainQueue();
    },
    function (e) {
      console.log('Error sending ' + item.label + ': ' + JSON.stringify(e));
      sending = false;
      drainQueue();
    });
}

function enqueueSend(msg, label) {
  sendQueue.push({ msg: msg, label: label });
  drainQueue();
}

function getClaySetting(key) {
  try {
    var settings = JSON.parse(localStorage.getItem('clay-settings'));
    if (settings && settings[key] != null) return settings[key];
  } catch (e) {}
  return null;
}

function getTempUnit() {
  var unit = getClaySetting('TempUnit');
  return unit != null && parseInt(unit, 10) === 1 ? 'celsius' : 'fahrenheit';
}

// WMO weather code -> condition enum shared with main.c:
// 0 clear · 1 partly · 2 overcast · 3 fog · 4 rain · 5 snow · 6 storm
function conditionFromWmo(code) {
  if (code === 0) return 0;
  if (code === 1 || code === 2) return 1;
  if (code === 3) return 2;
  if (code === 45 || code === 48) return 3;
  if (code >= 51 && code <= 67) return 4;   // drizzle + rain + freezing rain
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 5;
  if (code >= 80 && code <= 82) return 4;   // rain showers
  if (code >= 95) return 6;
  return 2;
}

// Unix seconds -> watch/phone local clock minutes.
function localMinutes(seconds) {
  var date = new Date(seconds * 1000);
  return date.getHours() * 60 + date.getMinutes();
}

function locationSuccess(pos, generation) {
  if (generation !== weatherGeneration) return;
  var lat = pos.coords.latitude;
  var lon = pos.coords.longitude;

  var weatherUrl = 'https://api.open-meteo.com/v1/forecast?' +
    'latitude=' + lat + '&longitude=' + lon +
    '&current=temperature_2m,weather_code' +
    '&daily=temperature_2m_max,temperature_2m_min,sunrise,sunset' +
    '&temperature_unit=' + getTempUnit() +
    '&timezone=auto&timeformat=unixtime' +
    '&forecast_days=1';

  xhrRequest(weatherUrl, 'GET', function (weatherResp) {
    if (generation !== weatherGeneration) return;
    if (!weatherResp) {
      console.log('Weather request failed');
      return;
    }
    var w;
    try {
      w = JSON.parse(weatherResp);
      if (!w.current || !w.daily || !w.daily.temperature_2m_max || !w.daily.temperature_2m_min ||
          !w.daily.sunrise || !w.daily.sunset ||
          [w.current.temperature_2m, w.current.weather_code, w.daily.temperature_2m_max[0],
           w.daily.temperature_2m_min[0], w.daily.sunrise[0], w.daily.sunset[0]].some(function (v) {
             return typeof v !== 'number' || !isFinite(v);
           })) return;
      enqueueSend({
        'TEMPERATURE': Math.round(w.current.temperature_2m),
        'TEMP_HIGH': Math.round(w.daily.temperature_2m_max[0]),
        'TEMP_LOW': Math.round(w.daily.temperature_2m_min[0]),
        'CONDITION': conditionFromWmo(w.current.weather_code),
        'SUNRISE_MIN': localMinutes(w.daily.sunrise[0]),
        'SUNSET_MIN': localMinutes(w.daily.sunset[0])
      }, 'weather');
    } catch (e) {
      console.log('Weather parse error: ' + e);
    }
  });
}

function locationError(err) {
  console.log('Error requesting location: ' + err);
}

function getWeather() {
  var generation = ++weatherGeneration;
  var place = String(getClaySetting('WeatherLocation') || '').trim();
  function use(lat, lon) {
    if (generation !== weatherGeneration) return;
    if (typeof lat === 'number' && typeof lon === 'number' &&
        isFinite(lat) && isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180) {
      locationSuccess({coords: {latitude: lat, longitude: lon}}, generation);
    } else console.log('Invalid weather coordinates');
  }
  if (!place) {
    navigator.geolocation.getCurrentPosition(function (pos) {
      use(pos.coords.latitude, pos.coords.longitude);
    }, locationError, {timeout: 15000, maximumAge: WEATHER_POLL_MINUTES * 60 * 1000});
    return;
  }
  var coords = place.match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
  if (coords) { use(Number(coords[1]), Number(coords[2])); return; }
  var cached;
  try { cached = JSON.parse(localStorage.getItem('weather-place')); } catch (e) {}
  if (cached && cached.place === place) { use(cached.lat, cached.lon); return; }
  var compact = place.replace(/\s/g, '').toUpperCase();
  var postcode = /^(?:[A-Z]{1,2}[0-9][0-9A-Z]?[0-9][A-Z]{2}|GIR0AA)$/.test(compact);
  var url = postcode
    ? 'https://api.postcodes.io/postcodes/' + encodeURIComponent(compact)
    : 'https://geocoding-api.open-meteo.com/v1/search?count=10&language=en&name=' + encodeURIComponent(place);
  xhrRequest(url, 'GET', function (resp) {
    if (generation !== weatherGeneration) return;
    try {
      var data = JSON.parse(resp);
      var result = postcode ? data.result : (data.results || [])[0];
      if (!result || !isFinite(result.latitude) || !isFinite(result.longitude)) {
        console.log('Weather location not found'); return;
      }
      localStorage.setItem('weather-place', JSON.stringify({place: place, lat: result.latitude, lon: result.longitude}));
      use(result.latitude, result.longitude);
    } catch (e) { console.log('Weather location lookup failed'); }
  });
}

// ---- Native telephone calendar ----

function utf8ByteLength(s) {
  var bytes = 0;
  for (var i = 0; i < s.length; i++) {
    var c = s.charCodeAt(i);
    if (c < 0x80) bytes += 1;
    else if (c < 0x800) bytes += 2;
    else if (c >= 0xd800 && c <= 0xdbff) { bytes += 4; i++; }  // surrogate pair
    else bytes += 3;
  }
  return bytes;
}

// Truncate by characters AND UTF-8 bytes: the C-side buffers are 28 bytes,
// and cutting mid-character would produce invalid UTF-8 the watch won't draw.
function truncate(s, n, maxBytes) {
  s = String(s || '');
  if (s.length > n) s = s.slice(0, n);
  while (s.length && (utf8ByteLength(s) > maxBytes || /[\uD800-\uDBFF]$/.test(s))) s = s.slice(0, -1);
  return s;
}

function sendEvent(ev) {
  enqueueSend({
    'EVENT_DAY': ev ? ev.day : -1,
    'EVENT_START_MIN': ev ? ev.startMin : 0,
    'EVENT_TITLE': ev ? truncate(ev.title, 24, 27) : '',
    'EVENT_LOCATION': ev ? truncate(ev.location, 24, 27) : '',
    'EVENT_DATE': ev ? ev.date : 0,
    'EVENT_ALL_DAY': ev && ev.allDay ? 1 : 0,
    'EVENT_END': ev ? ev.end : 0
  }, 'event');
}

function getCalendar() {
  var enabled = getClaySetting('CalendarEnabled');
  if (enabled === false || enabled === 0 || enabled === '0' || enabled === 'false') {
    ++calendarGeneration;
    if (calendarSubscription) calendarSubscription.unsubscribe();
    calendarSubscription = null;
    calendarStarting = false;
    sendEvent(null);
    return;
  }
  if (calendarSubscription || calendarStarting) return;
  if (typeof Pebble.subscribeToSource !== 'function') {
    console.log('Native calendar API unavailable; update Rockpool');
    return;
  }
  var generation = ++calendarGeneration;
  calendarStarting = true;
  try {
    var subscription = Pebble.subscribeToSource({
      category: 'calendar', item: 'event', limit: 100,
      properties: ['name', 'location', 'starts_at', 'ends_at', 'all_day'],
      onData: function (data) {
        if (generation !== calendarGeneration) return;
        if (!data || !Array.isArray(data.instances)) return;
        sendEvent(nativeCalendar.nextEvent(data.instances, new Date()));
      },
      onError: function (error) {
        if (generation !== calendarGeneration) return;
        console.log('Native calendar unavailable: ' + (error && error.code || 'unknown'));
        // Retry on the next watch refresh; never log event details.
        ++calendarGeneration;
        if (calendarSubscription) calendarSubscription.unsubscribe();
        calendarSubscription = null;
        calendarStarting = false;
        if (error && error.code === 'PERMISSION_DENIED') sendEvent(null);
      }
    });
    if (generation === calendarGeneration) {
      calendarSubscription = subscription;
      calendarStarting = false;
    } else if (subscription) subscription.unsubscribe();
  } catch (e) {
    calendarStarting = false;
    console.log('Unable to subscribe to phone calendar');
  }
}

function refreshAll() {
  getWeather();
  getCalendar();
}

Pebble.addEventListener('ready', function (e) {
  console.log('PebbleKit JS ready');
  refreshAll();
});

Pebble.addEventListener('appmessage', function (e) {
  console.log('AppMessage received');
  refreshAll();
});

Pebble.addEventListener('showConfiguration', function () {
  Pebble.openURL(clay.generateUrl());
});

// Clay is not auto-handling events so we can strip the JS-only settings
// from the AppMessage: long settings can overflow the watch's 256-byte inbox
// and the whole settings message gets dropped.
Pebble.addEventListener('webviewclosed', function (e) {
  if (!e || !e.response) return;
  // getSettings() persists to localStorage and returns the message keyed by number
  var settings = clay.getSettings(e.response);
  delete settings[messageKeys.IcsUrl];
  delete settings[messageKeys.WeatherLocation];
  delete settings[messageKeys.CalendarEnabled];
  delete settings[messageKeys.TempUnit];
  enqueueSend(settings, 'settings');
  refreshAll();
});
