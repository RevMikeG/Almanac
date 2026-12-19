module.exports = [
  {
    "type": "heading",
    "defaultValue": "Almanac SF Settings"
  },
  {
    "type": "section",
    "items": [
      {
        "type": "color",
        "messageKey": "PrimaryColor",
        "label": "Accent Color",
        "defaultValue": "0x0000FF"
      },
      {
        "type": "color",
        "messageKey": "BackgroundColor",
        "label": "Background Color",
        "defaultValue": "0xFFFFFF"
      },
      {
        "type": "color",
        "messageKey": "ForegroundColor",
        "label": "Text Color",
        "defaultValue": "0x000000"
      },
      {
        "type": "select",
        "messageKey": "TempUnit",
        "label": "Temperature Unit",
        "defaultValue": 0,
        "options": [
          {
            "label": "Fahrenheit (°F)",
            "value": 0
          },
          {
            "label": "Celsius (°C)",
            "value": 1
          }
        ]
      },
      {
        "type": "select",
        "messageKey": "TopLeft",
        "label": "Top Left Display",
        "defaultValue": 0,
        "options": [
          {
            "label": "None",
            "value": 0
          },
          {
            "label": "Steps",
            "value": 1
          },
          {
            "label": "Heart Rate",
            "value": 2
          },
          {
            "label": "Battery",
            "value": 3
          }
        ]
      },
      {
        "type": "toggle",
        "messageKey": "SwapBlocks",
        "label": "Weather Above Event",
        "description": "Show the weather block directly under the time and the next event below it.",
        "defaultValue": false
      },
      {
        "type": "select",
        "messageKey": "Language",
        "label": "Language",
        "defaultValue": 0,
        "options": [
          {
            "label": "English",
            "value": 0
          },
          {
            "label": "Deutsch",
            "value": 1
          },
          {
            "label": "Français",
            "value": 2
          },
          {
            "label": "Español",
            "value": 3
          },
          {
            "label": "Italiano",
            "value": 4
          },
          {
            "label": "Português",
            "value": 5
          },
          {
            "label": "Nederlands",
            "value": 6
          },
          {
            "label": "Magyar",
            "value": 7
          }
        ]
      }
    ]
  },
  {
    "type": "section",
    "items": [
      {
        "type": "heading",
        "defaultValue": "Calendar"
      },
      {
        "type": "toggle",
        "messageKey": "CalendarEnabled",
        "label": "Phone calendar",
        "defaultValue": true,
        "description": "Show events from enabled phone calendars. Requires calendar permission in Rockpool."
      },
      {
        "type": "toggle",
        "messageKey": "ShowAllDay",
        "label": "Show all-day events",
        "defaultValue": false,
        "description": "Keep off to show only timed appointments."
      },
      {
        "type": "checkboxgroup",
        "messageKey": "CalendarChoices",
        "label": "Calendars to display",
        "defaultValue": [],
        "options": [],
        "description": "Calendars are discovered from upcoming events. Uncheck any you do not want on the watchface."
      },
      {
        "type": "toggle",
        "messageKey": "CalendarIncludeNew",
        "label": "Include newly discovered calendars",
        "defaultValue": true,
        "description": "If off, calendars discovered later will be excluded until you select them here."
      }
    ]
  },
  {
    "type": "section",
    "items": [
      {
        "type": "heading",
        "defaultValue": "Weather location"
      },
      {
        "type": "input",
        "messageKey": "WeatherLocation",
        "label": "Fixed location",
        "defaultValue": "",
        "description": "Leave blank for automatic GPS. Enter a town (e.g. Skipton) or full UK postcode. For ambiguous places use a postcode or latitude,longitude.",
        "attributes": {
          "placeholder": "Town, postcode or coordinates",
          "type": "text"
        }
      }
    ]
  },
  {
    "type": "submit",
    "defaultValue": "Save"
  }
];
