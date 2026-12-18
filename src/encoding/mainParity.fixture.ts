/** Pinned default proposals after requiring matched map geometry. All previous non-map candidates, reasons and costs were verified before updating this fixture. */
import type { FitColumn } from './index.js';

export interface ParityCase {
  readonly name: string;
  readonly columns: readonly FitColumn[];
  readonly absence?: { readonly field: string; readonly states: readonly string[] };
}

export const PARITY_TABLES: readonly ParityCase[] = [
  {
    "name": "a week, a measure and a category",
    "columns": [
      {
        "name": "week",
        "type": "date"
      },
      {
        "name": "cases",
        "type": "number",
        "role": "measure"
      },
      {
        "name": "disease",
        "type": "string",
        "role": "dimension"
      }
    ]
  },
  {
    "name": "a category and a measure, bare",
    "columns": [
      {
        "name": "region",
        "type": "string"
      },
      {
        "name": "sales",
        "type": "number"
      }
    ]
  },
  {
    "name": "a jurisdiction for a map",
    "columns": [
      {
        "name": "jurisdiction",
        "type": "string",
        "role": "dimension"
      },
      {
        "name": "cases",
        "type": "number",
        "role": "measure"
      },
      {
        "name": "week",
        "type": "date"
      }
    ]
  },
  {
    "name": "two numbers for a scatter",
    "columns": [
      {
        "name": "mass",
        "type": "number"
      },
      {
        "name": "length",
        "type": "number"
      },
      {
        "name": "kind",
        "type": "string"
      }
    ]
  },
  {
    "name": "an identifier beside the rest",
    "columns": [
      {
        "name": "id",
        "type": "string",
        "role": "identifier"
      },
      {
        "name": "group",
        "type": "string",
        "role": "dimension"
      },
      {
        "name": "value",
        "type": "number",
        "role": "measure"
      }
    ]
  },
  {
    "name": "a heatmap shape",
    "columns": [
      {
        "name": "row",
        "type": "string",
        "role": "dimension"
      },
      {
        "name": "column",
        "type": "string",
        "role": "dimension"
      },
      {
        "name": "count",
        "type": "number",
        "role": "measure"
      }
    ]
  },
  {
    "name": "a network shape",
    "columns": [
      {
        "name": "node",
        "type": "string",
        "role": "identifier"
      },
      {
        "name": "x",
        "type": "number"
      },
      {
        "name": "y",
        "type": "number"
      }
    ]
  },
  {
    "name": "booleans and dates",
    "columns": [
      {
        "name": "flag",
        "type": "boolean"
      },
      {
        "name": "when",
        "type": "date"
      },
      {
        "name": "n",
        "type": "number"
      }
    ]
  },
  {
    "name": "declared scales and labels",
    "columns": [
      {
        "name": "code",
        "type": "number",
        "scale": "discrete"
      },
      {
        "name": "score",
        "type": "number",
        "scale": "continuous",
        "label": "Score"
      },
      {
        "name": "site",
        "type": "string",
        "label": "Site"
      }
    ]
  },
  {
    "name": "old counts that decide nothing new",
    "columns": [
      {
        "name": "kind",
        "type": "string",
        "cardinality": 4,
        "nonMissing": 40
      },
      {
        "name": "mass",
        "type": "number",
        "cardinality": 38,
        "nonMissing": 40
      },
      {
        "name": "length",
        "type": "number",
        "cardinality": 12,
        "nonMissing": 30
      },
      {
        "name": "label",
        "type": "string",
        "cardinality": 5,
        "nonMissing": 5
      }
    ]
  },
  {
    "name": "an absence vocabulary",
    "columns": [
      {
        "name": "week",
        "type": "date"
      },
      {
        "name": "cases",
        "type": "number",
        "role": "measure"
      },
      {
        "name": "report_state",
        "type": "string"
      },
      {
        "name": "jurisdiction",
        "type": "string"
      }
    ],
    "absence": {
      "field": "report_state",
      "states": [
        "present",
        "unavailable",
        "unknown"
      ]
    }
  },
  {
    "name": "untyped columns",
    "columns": [
      {
        "name": "a"
      },
      {
        "name": "b"
      },
      {
        "name": "c",
        "type": "number"
      }
    ]
  },
  {
    "name": "one column",
    "columns": [
      {
        "name": "n",
        "type": "number"
      }
    ]
  },
  {
    "name": "many columns, caps bite",
    "columns": [
      {
        "name": "a",
        "type": "number"
      },
      {
        "name": "b",
        "type": "number"
      },
      {
        "name": "c",
        "type": "number"
      },
      {
        "name": "d",
        "type": "number"
      },
      {
        "name": "e",
        "type": "number"
      },
      {
        "name": "s",
        "type": "string"
      },
      {
        "name": "t",
        "type": "string"
      },
      {
        "name": "u",
        "type": "string"
      },
      {
        "name": "v",
        "type": "string"
      },
      {
        "name": "w",
        "type": "string"
      }
    ]
  }
];

export const MAIN_ANSWERS = [
  {
    "proposals": [
      {
        "chartKind": "line",
        "channels": {
          "x": "week",
          "y": "cases"
        },
        "reasons": {
          "x": "the x of a line takes a number, a date, a string or a boolean; \"week\" is a date and x is an ordered axis — time is the thing an axis reads best",
          "y": "the y of a line takes a number; \"cases\" is a declared measure, and y carries a magnitude"
        },
        "cost": 0
      },
      {
        "chartKind": "histogram",
        "channels": {
          "x": "week"
        },
        "reasons": {
          "x": "the x of a histogram takes a number or a date; \"week\" is a date and x is an ordered axis — time is the thing an axis reads best"
        },
        "cost": 0
      },
      {
        "chartKind": "bar",
        "channels": {
          "x": "disease",
          "y": "cases"
        },
        "reasons": {
          "x": "the x of a bar takes a discrete column; no rule in this policy names \"disease\" for x — it is offered among the columns no rule names, in the order the table lists them",
          "y": "the y of a bar takes a number; \"cases\" is a declared measure, and y carries a magnitude"
        },
        "cost": 0
      },
      {
        "chartKind": "boxplot",
        "channels": {
          "x": "disease",
          "y": "cases"
        },
        "reasons": {
          "x": "the x of a boxplot takes a discrete column; no rule in this policy names \"disease\" for x — it is offered among the columns no rule names, in the order the table lists them",
          "y": "the y of a boxplot takes a number; \"cases\" is a declared measure, and y carries a magnitude"
        },
        "cost": 0
      },
      {
        "chartKind": "scatter",
        "channels": {
          "x": "week",
          "y": "cases"
        },
        "reasons": {
          "x": "the x of a scatter takes a number or a date; \"week\" is a date and x is an ordered axis — time is the thing an axis reads best",
          "y": "the y of a scatter takes a number or a date; \"cases\" is a declared measure, and y carries a magnitude"
        },
        "cost": 1
      },
      {
        "chartKind": "scatter",
        "channels": {
          "x": "cases",
          "y": "week"
        },
        "reasons": {
          "x": "the x of a scatter takes a number or a date; \"cases\" is a declared measure, and x carries a magnitude",
          "y": "the y of a scatter takes a number or a date; \"week\" is a date and y is an ordered axis — time is the thing an axis reads best"
        },
        "cost": 1
      },
      {
        "chartKind": "point",
        "channels": {
          "x": "week",
          "y": "cases"
        },
        "reasons": {
          "x": "the x of a point takes a number or a date; \"week\" is a date and x is an ordered axis — time is the thing an axis reads best",
          "y": "the y of a point takes a number or a date; \"cases\" is a declared measure, and y carries a magnitude"
        },
        "cost": 1
      },
      {
        "chartKind": "point",
        "channels": {
          "x": "cases",
          "y": "week"
        },
        "reasons": {
          "x": "the x of a point takes a number or a date; \"cases\" is a declared measure, and x carries a magnitude",
          "y": "the y of a point takes a number or a date; \"week\" is a date and y is an ordered axis — time is the thing an axis reads best"
        },
        "cost": 1
      }
    ],
    "notEnumerated": [
      "10 proposals were found and the first 8 came back — ask for a larger limit to see the rest"
    ]
  },
  {
    "proposals": [
      {
        "chartKind": "bar",
        "channels": {
          "x": "region",
          "y": "sales"
        },
        "reasons": {
          "x": "the x of a bar takes a discrete column; no rule in this policy names \"region\" for x — it is offered among the columns no rule names, in the order the table lists them",
          "y": "the y of a bar takes a number; \"sales\" is continuous — it carries an order of its own, and y is an ordered axis; a category has no order to read along one"
        },
        "cost": 0
      },
      {
        "chartKind": "boxplot",
        "channels": {
          "x": "region",
          "y": "sales"
        },
        "reasons": {
          "x": "the x of a boxplot takes a discrete column; no rule in this policy names \"region\" for x — it is offered among the columns no rule names, in the order the table lists them",
          "y": "the y of a boxplot takes a number; \"sales\" is continuous — it carries an order of its own, and y is an ordered axis; a category has no order to read along one"
        },
        "cost": 0
      },
      {
        "chartKind": "histogram",
        "channels": {
          "x": "sales"
        },
        "reasons": {
          "x": "the x of a histogram takes a number or a date; \"sales\" is continuous — it carries an order of its own, and x is an ordered axis; a category has no order to read along one"
        },
        "cost": 0
      },
      {
        "chartKind": "line",
        "channels": {
          "x": "region",
          "y": "sales"
        },
        "reasons": {
          "x": "the x of a line takes a number, a date, a string or a boolean; no rule in this policy names \"region\" for x — it is offered among the columns no rule names, in the order the table lists them",
          "y": "the y of a line takes a number; \"sales\" is continuous — it carries an order of its own, and y is an ordered axis; a category has no order to read along one"
        },
        "cost": 1
      }
    ],
    "notEnumerated": []
  },
  {
    "proposals": [
      {
        "chartKind": "line",
        "channels": {
          "x": "week",
          "y": "cases"
        },
        "reasons": {
          "x": "the x of a line takes a number, a date, a string or a boolean; \"week\" is a date and x is an ordered axis — time is the thing an axis reads best",
          "y": "the y of a line takes a number; \"cases\" is a declared measure, and y carries a magnitude"
        },
        "cost": 0
      },
      {
        "chartKind": "histogram",
        "channels": {
          "x": "week"
        },
        "reasons": {
          "x": "the x of a histogram takes a number or a date; \"week\" is a date and x is an ordered axis — time is the thing an axis reads best"
        },
        "cost": 0
      },
      {
        "chartKind": "bar",
        "channels": {
          "x": "jurisdiction",
          "y": "cases"
        },
        "reasons": {
          "x": "the x of a bar takes a discrete column; no rule in this policy names \"jurisdiction\" for x — it is offered among the columns no rule names, in the order the table lists them",
          "y": "the y of a bar takes a number; \"cases\" is a declared measure, and y carries a magnitude"
        },
        "cost": 0
      },
      {
        "chartKind": "boxplot",
        "channels": {
          "x": "jurisdiction",
          "y": "cases"
        },
        "reasons": {
          "x": "the x of a boxplot takes a discrete column; no rule in this policy names \"jurisdiction\" for x — it is offered among the columns no rule names, in the order the table lists them",
          "y": "the y of a boxplot takes a number; \"cases\" is a declared measure, and y carries a magnitude"
        },
        "cost": 0
      },
      {
        "chartKind": "scatter",
        "channels": {
          "x": "week",
          "y": "cases"
        },
        "reasons": {
          "x": "the x of a scatter takes a number or a date; \"week\" is a date and x is an ordered axis — time is the thing an axis reads best",
          "y": "the y of a scatter takes a number or a date; \"cases\" is a declared measure, and y carries a magnitude"
        },
        "cost": 1
      },
      {
        "chartKind": "scatter",
        "channels": {
          "x": "cases",
          "y": "week"
        },
        "reasons": {
          "x": "the x of a scatter takes a number or a date; \"cases\" is a declared measure, and x carries a magnitude",
          "y": "the y of a scatter takes a number or a date; \"week\" is a date and y is an ordered axis — time is the thing an axis reads best"
        },
        "cost": 1
      },
      {
        "chartKind": "point",
        "channels": {
          "x": "week",
          "y": "cases"
        },
        "reasons": {
          "x": "the x of a point takes a number or a date; \"week\" is a date and x is an ordered axis — time is the thing an axis reads best",
          "y": "the y of a point takes a number or a date; \"cases\" is a declared measure, and y carries a magnitude"
        },
        "cost": 1
      },
      {
        "chartKind": "point",
        "channels": {
          "x": "cases",
          "y": "week"
        },
        "reasons": {
          "x": "the x of a point takes a number or a date; \"cases\" is a declared measure, and x carries a magnitude",
          "y": "the y of a point takes a number or a date; \"week\" is a date and y is an ordered axis — time is the thing an axis reads best"
        },
        "cost": 1
      }
    ],
    "notEnumerated": [
      "10 proposals were found and the first 8 came back — ask for a larger limit to see the rest"
    ]
  },
  {
    "proposals": [
      {
        "chartKind": "histogram",
        "channels": {
          "x": "mass"
        },
        "reasons": {
          "x": "the x of a histogram takes a number or a date; \"mass\" is continuous — it carries an order of its own, and x is an ordered axis; a category has no order to read along one"
        },
        "cost": 0
      },
      {
        "chartKind": "bar",
        "channels": {
          "x": "kind",
          "y": "mass"
        },
        "reasons": {
          "x": "the x of a bar takes a discrete column; no rule in this policy names \"kind\" for x — it is offered among the columns no rule names, in the order the table lists them",
          "y": "the y of a bar takes a number; \"mass\" is continuous — it carries an order of its own, and y is an ordered axis; a category has no order to read along one"
        },
        "cost": 0
      },
      {
        "chartKind": "boxplot",
        "channels": {
          "x": "kind",
          "y": "mass"
        },
        "reasons": {
          "x": "the x of a boxplot takes a discrete column; no rule in this policy names \"kind\" for x — it is offered among the columns no rule names, in the order the table lists them",
          "y": "the y of a boxplot takes a number; \"mass\" is continuous — it carries an order of its own, and y is an ordered axis; a category has no order to read along one"
        },
        "cost": 0
      },
      {
        "chartKind": "line",
        "channels": {
          "x": "mass",
          "y": "length"
        },
        "reasons": {
          "x": "the x of a line takes a number, a date, a string or a boolean; \"mass\" is continuous — it carries an order of its own, and x is an ordered axis; a category has no order to read along one",
          "y": "the y of a line takes a number; \"length\" is continuous — it carries an order of its own, and y is an ordered axis; a category has no order to read along one"
        },
        "cost": 1
      },
      {
        "chartKind": "line",
        "channels": {
          "x": "length",
          "y": "mass"
        },
        "reasons": {
          "x": "the x of a line takes a number, a date, a string or a boolean; \"length\" is continuous — it carries an order of its own, and x is an ordered axis; a category has no order to read along one",
          "y": "the y of a line takes a number; \"mass\" is continuous — it carries an order of its own, and y is an ordered axis; a category has no order to read along one"
        },
        "cost": 1
      },
      {
        "chartKind": "scatter",
        "channels": {
          "x": "mass",
          "y": "length"
        },
        "reasons": {
          "x": "the x of a scatter takes a number or a date; \"mass\" is continuous — it carries an order of its own, and x is an ordered axis; a category has no order to read along one",
          "y": "the y of a scatter takes a number or a date; \"length\" is continuous — it carries an order of its own, and y is an ordered axis; a category has no order to read along one"
        },
        "cost": 1
      },
      {
        "chartKind": "scatter",
        "channels": {
          "x": "length",
          "y": "mass"
        },
        "reasons": {
          "x": "the x of a scatter takes a number or a date; \"length\" is continuous — it carries an order of its own, and x is an ordered axis; a category has no order to read along one",
          "y": "the y of a scatter takes a number or a date; \"mass\" is continuous — it carries an order of its own, and y is an ordered axis; a category has no order to read along one"
        },
        "cost": 1
      },
      {
        "chartKind": "point",
        "channels": {
          "x": "mass",
          "y": "length"
        },
        "reasons": {
          "x": "the x of a point takes a number or a date; \"mass\" is continuous — it carries an order of its own, and x is an ordered axis; a category has no order to read along one",
          "y": "the y of a point takes a number or a date; \"length\" is continuous — it carries an order of its own, and y is an ordered axis; a category has no order to read along one"
        },
        "cost": 1
      }
    ],
    "notEnumerated": [
      "14 proposals were found and the first 8 came back — ask for a larger limit to see the rest"
    ]
  },
  {
    "proposals": [
      {
        "chartKind": "histogram",
        "channels": {
          "x": "value"
        },
        "reasons": {
          "x": "the x of a histogram takes a number or a date; \"value\" is a declared measure, and x carries a magnitude"
        },
        "cost": 0
      },
      {
        "chartKind": "bar",
        "channels": {
          "x": "group",
          "y": "value"
        },
        "reasons": {
          "x": "the x of a bar takes a discrete column; no rule in this policy names \"group\" for x — it is offered among the columns no rule names, in the order the table lists them",
          "y": "the y of a bar takes a number; \"value\" is a declared measure, and y carries a magnitude"
        },
        "cost": 0
      },
      {
        "chartKind": "boxplot",
        "channels": {
          "x": "group",
          "y": "value"
        },
        "reasons": {
          "x": "the x of a boxplot takes a discrete column; no rule in this policy names \"group\" for x — it is offered among the columns no rule names, in the order the table lists them",
          "y": "the y of a boxplot takes a number; \"value\" is a declared measure, and y carries a magnitude"
        },
        "cost": 0
      },
      {
        "chartKind": "heatmap",
        "channels": {
          "x": "group",
          "y": "id",
          "color": "value"
        },
        "reasons": {
          "x": "the x of a heatmap takes a discrete column; no rule in this policy names \"group\" for x — it is offered among the columns no rule names, in the order the table lists them",
          "y": "the y of a heatmap takes a discrete column; \"id\" is a declared identifier, and one mark per row is a list rather than a chart — it is offered after every column that names something shared",
          "color": "the color of a heatmap takes a number; no rule in this policy names \"value\" for color — it is offered among the columns no rule names, in the order the table lists them"
        },
        "cost": 1
      },
      {
        "chartKind": "heatmap",
        "channels": {
          "x": "id",
          "y": "group",
          "color": "value"
        },
        "reasons": {
          "x": "the x of a heatmap takes a discrete column; \"id\" is a declared identifier, and one mark per row is a list rather than a chart — it is offered after every column that names something shared",
          "y": "the y of a heatmap takes a discrete column; no rule in this policy names \"group\" for y — it is offered among the columns no rule names, in the order the table lists them",
          "color": "the color of a heatmap takes a number; no rule in this policy names \"value\" for color — it is offered among the columns no rule names, in the order the table lists them"
        },
        "cost": 1
      },
      {
        "chartKind": "line",
        "channels": {
          "x": "group",
          "y": "value"
        },
        "reasons": {
          "x": "the x of a line takes a number, a date, a string or a boolean; no rule in this policy names \"group\" for x — it is offered among the columns no rule names, in the order the table lists them",
          "y": "the y of a line takes a number; \"value\" is a declared measure, and y carries a magnitude"
        },
        "cost": 1
      },
      {
        "chartKind": "bar",
        "channels": {
          "x": "id",
          "y": "value"
        },
        "reasons": {
          "x": "the x of a bar takes a discrete column; \"id\" is a declared identifier, and one mark per row is a list rather than a chart — it is offered after every column that names something shared",
          "y": "the y of a bar takes a number; \"value\" is a declared measure, and y carries a magnitude"
        },
        "cost": 1
      },
      {
        "chartKind": "boxplot",
        "channels": {
          "x": "id",
          "y": "value"
        },
        "reasons": {
          "x": "the x of a boxplot takes a discrete column; \"id\" is a declared identifier, and one mark per row is a list rather than a chart — it is offered after every column that names something shared",
          "y": "the y of a boxplot takes a number; \"value\" is a declared measure, and y carries a magnitude"
        },
        "cost": 1
      }
    ],
    "notEnumerated": []
  },
  {
    "proposals": [
      {
        "chartKind": "histogram",
        "channels": {
          "x": "count"
        },
        "reasons": {
          "x": "the x of a histogram takes a number or a date; \"count\" is a declared measure, and x carries a magnitude"
        },
        "cost": 0
      },
      {
        "chartKind": "bar",
        "channels": {
          "x": "row",
          "y": "count"
        },
        "reasons": {
          "x": "the x of a bar takes a discrete column; no rule in this policy names \"row\" for x — it is offered among the columns no rule names, in the order the table lists them",
          "y": "the y of a bar takes a number; \"count\" is a declared measure, and y carries a magnitude"
        },
        "cost": 0
      },
      {
        "chartKind": "boxplot",
        "channels": {
          "x": "row",
          "y": "count"
        },
        "reasons": {
          "x": "the x of a boxplot takes a discrete column; no rule in this policy names \"row\" for x — it is offered among the columns no rule names, in the order the table lists them",
          "y": "the y of a boxplot takes a number; \"count\" is a declared measure, and y carries a magnitude"
        },
        "cost": 0
      },
      {
        "chartKind": "heatmap",
        "channels": {
          "x": "row",
          "y": "column",
          "color": "count"
        },
        "reasons": {
          "x": "the x of a heatmap takes a discrete column; no rule in this policy names \"row\" for x — it is offered among the columns no rule names, in the order the table lists them",
          "y": "the y of a heatmap takes a discrete column; no rule in this policy names \"column\" for y — it is offered among the columns no rule names, in the order the table lists them",
          "color": "the color of a heatmap takes a number; no rule in this policy names \"count\" for color — it is offered among the columns no rule names, in the order the table lists them"
        },
        "cost": 1
      },
      {
        "chartKind": "heatmap",
        "channels": {
          "x": "column",
          "y": "row",
          "color": "count"
        },
        "reasons": {
          "x": "the x of a heatmap takes a discrete column; no rule in this policy names \"column\" for x — it is offered among the columns no rule names, in the order the table lists them",
          "y": "the y of a heatmap takes a discrete column; no rule in this policy names \"row\" for y — it is offered among the columns no rule names, in the order the table lists them",
          "color": "the color of a heatmap takes a number; no rule in this policy names \"count\" for color — it is offered among the columns no rule names, in the order the table lists them"
        },
        "cost": 1
      },
      {
        "chartKind": "line",
        "channels": {
          "x": "row",
          "y": "count"
        },
        "reasons": {
          "x": "the x of a line takes a number, a date, a string or a boolean; no rule in this policy names \"row\" for x — it is offered among the columns no rule names, in the order the table lists them",
          "y": "the y of a line takes a number; \"count\" is a declared measure, and y carries a magnitude"
        },
        "cost": 1
      },
      {
        "chartKind": "bar",
        "channels": {
          "x": "column",
          "y": "count"
        },
        "reasons": {
          "x": "the x of a bar takes a discrete column; no rule in this policy names \"column\" for x — it is offered among the columns no rule names, in the order the table lists them",
          "y": "the y of a bar takes a number; \"count\" is a declared measure, and y carries a magnitude"
        },
        "cost": 1
      },
      {
        "chartKind": "boxplot",
        "channels": {
          "x": "column",
          "y": "count"
        },
        "reasons": {
          "x": "the x of a boxplot takes a discrete column; no rule in this policy names \"column\" for x — it is offered among the columns no rule names, in the order the table lists them",
          "y": "the y of a boxplot takes a number; \"count\" is a declared measure, and y carries a magnitude"
        },
        "cost": 1
      }
    ],
    "notEnumerated": [
      "9 proposals were found and the first 8 came back — ask for a larger limit to see the rest"
    ]
  },
  {
    "proposals": [
      {
        "chartKind": "line",
        "channels": {
          "x": "x",
          "y": "y"
        },
        "reasons": {
          "x": "the x of a line takes a number, a date, a string or a boolean; \"x\" is named for the x channel — somebody called it that, which is the most specific thing anybody has said about it",
          "y": "the y of a line takes a number; \"y\" is named for the y channel — somebody called it that, which is the most specific thing anybody has said about it"
        },
        "cost": 0
      },
      {
        "chartKind": "scatter",
        "channels": {
          "x": "x",
          "y": "y"
        },
        "reasons": {
          "x": "the x of a scatter takes a number or a date; \"x\" is named for the x channel — somebody called it that, which is the most specific thing anybody has said about it",
          "y": "the y of a scatter takes a number or a date; \"y\" is named for the y channel — somebody called it that, which is the most specific thing anybody has said about it"
        },
        "cost": 0
      },
      {
        "chartKind": "point",
        "channels": {
          "x": "x",
          "y": "y"
        },
        "reasons": {
          "x": "the x of a point takes a number or a date; \"x\" is named for the x channel — somebody called it that, which is the most specific thing anybody has said about it",
          "y": "the y of a point takes a number or a date; \"y\" is named for the y channel — somebody called it that, which is the most specific thing anybody has said about it"
        },
        "cost": 0
      },
      {
        "chartKind": "histogram",
        "channels": {
          "x": "x"
        },
        "reasons": {
          "x": "the x of a histogram takes a number or a date; \"x\" is named for the x channel — somebody called it that, which is the most specific thing anybody has said about it"
        },
        "cost": 0
      },
      {
        "chartKind": "bar",
        "channels": {
          "x": "node",
          "y": "y"
        },
        "reasons": {
          "x": "the x of a bar takes a discrete column; \"node\" is a declared identifier, and one mark per row is a list rather than a chart — it is offered after every column that names something shared",
          "y": "the y of a bar takes a number; \"y\" is named for the y channel — somebody called it that, which is the most specific thing anybody has said about it"
        },
        "cost": 0
      },
      {
        "chartKind": "boxplot",
        "channels": {
          "x": "node",
          "y": "y"
        },
        "reasons": {
          "x": "the x of a boxplot takes a discrete column; \"node\" is a declared identifier, and one mark per row is a list rather than a chart — it is offered after every column that names something shared",
          "y": "the y of a boxplot takes a number; \"y\" is named for the y channel — somebody called it that, which is the most specific thing anybody has said about it"
        },
        "cost": 0
      },
      {
        "chartKind": "histogram",
        "channels": {
          "x": "y"
        },
        "reasons": {
          "x": "the x of a histogram takes a number or a date; \"y\" is continuous — it carries an order of its own, and x is an ordered axis; a category has no order to read along one"
        },
        "cost": 1
      },
      {
        "chartKind": "bar",
        "channels": {
          "x": "node",
          "y": "x"
        },
        "reasons": {
          "x": "the x of a bar takes a discrete column; \"node\" is a declared identifier, and one mark per row is a list rather than a chart — it is offered after every column that names something shared",
          "y": "the y of a bar takes a number; \"x\" is continuous — it carries an order of its own, and y is an ordered axis; a category has no order to read along one"
        },
        "cost": 1
      }
    ],
    "notEnumerated": [
      "12 proposals were found and the first 8 came back — ask for a larger limit to see the rest"
    ]
  },
  {
    "proposals": [
      {
        "chartKind": "line",
        "channels": {
          "x": "when",
          "y": "n"
        },
        "reasons": {
          "x": "the x of a line takes a number, a date, a string or a boolean; \"when\" is a date and x is an ordered axis — time is the thing an axis reads best",
          "y": "the y of a line takes a number; \"n\" is continuous — it carries an order of its own, and y is an ordered axis; a category has no order to read along one"
        },
        "cost": 0
      },
      {
        "chartKind": "histogram",
        "channels": {
          "x": "when"
        },
        "reasons": {
          "x": "the x of a histogram takes a number or a date; \"when\" is a date and x is an ordered axis — time is the thing an axis reads best"
        },
        "cost": 0
      },
      {
        "chartKind": "bar",
        "channels": {
          "x": "flag",
          "y": "n"
        },
        "reasons": {
          "x": "the x of a bar takes a discrete column; no rule in this policy names \"flag\" for x — it is offered among the columns no rule names, in the order the table lists them",
          "y": "the y of a bar takes a number; \"n\" is continuous — it carries an order of its own, and y is an ordered axis; a category has no order to read along one"
        },
        "cost": 0
      },
      {
        "chartKind": "boxplot",
        "channels": {
          "x": "flag",
          "y": "n"
        },
        "reasons": {
          "x": "the x of a boxplot takes a discrete column; no rule in this policy names \"flag\" for x — it is offered among the columns no rule names, in the order the table lists them",
          "y": "the y of a boxplot takes a number; \"n\" is continuous — it carries an order of its own, and y is an ordered axis; a category has no order to read along one"
        },
        "cost": 0
      },
      {
        "chartKind": "scatter",
        "channels": {
          "x": "when",
          "y": "n"
        },
        "reasons": {
          "x": "the x of a scatter takes a number or a date; \"when\" is a date and x is an ordered axis — time is the thing an axis reads best",
          "y": "the y of a scatter takes a number or a date; \"n\" is continuous — it carries an order of its own, and y is an ordered axis; a category has no order to read along one"
        },
        "cost": 1
      },
      {
        "chartKind": "scatter",
        "channels": {
          "x": "n",
          "y": "when"
        },
        "reasons": {
          "x": "the x of a scatter takes a number or a date; \"n\" is continuous — it carries an order of its own, and x is an ordered axis; a category has no order to read along one",
          "y": "the y of a scatter takes a number or a date; \"when\" is a date and y is an ordered axis — time is the thing an axis reads best"
        },
        "cost": 1
      },
      {
        "chartKind": "point",
        "channels": {
          "x": "when",
          "y": "n"
        },
        "reasons": {
          "x": "the x of a point takes a number or a date; \"when\" is a date and x is an ordered axis — time is the thing an axis reads best",
          "y": "the y of a point takes a number or a date; \"n\" is continuous — it carries an order of its own, and y is an ordered axis; a category has no order to read along one"
        },
        "cost": 1
      },
      {
        "chartKind": "point",
        "channels": {
          "x": "n",
          "y": "when"
        },
        "reasons": {
          "x": "the x of a point takes a number or a date; \"n\" is continuous — it carries an order of its own, and x is an ordered axis; a category has no order to read along one",
          "y": "the y of a point takes a number or a date; \"when\" is a date and y is an ordered axis — time is the thing an axis reads best"
        },
        "cost": 1
      }
    ],
    "notEnumerated": [
      "10 proposals were found and the first 8 came back — ask for a larger limit to see the rest"
    ]
  },
  {
    "proposals": [
      {
        "chartKind": "histogram",
        "channels": {
          "x": "score"
        },
        "reasons": {
          "x": "the x of a histogram takes a number or a date; \"score\" is continuous — it carries an order of its own, and x is an ordered axis; a category has no order to read along one"
        },
        "cost": 0
      },
      {
        "chartKind": "bar",
        "channels": {
          "x": "code",
          "y": "score"
        },
        "reasons": {
          "x": "the x of a bar takes a discrete column; no rule in this policy names \"code\" for x — it is offered among the columns no rule names, in the order the table lists them",
          "y": "the y of a bar takes a number; \"score\" is continuous — it carries an order of its own, and y is an ordered axis; a category has no order to read along one"
        },
        "cost": 0
      },
      {
        "chartKind": "boxplot",
        "channels": {
          "x": "code",
          "y": "score"
        },
        "reasons": {
          "x": "the x of a boxplot takes a discrete column; no rule in this policy names \"code\" for x — it is offered among the columns no rule names, in the order the table lists them",
          "y": "the y of a boxplot takes a number; \"score\" is continuous — it carries an order of its own, and y is an ordered axis; a category has no order to read along one"
        },
        "cost": 0
      },
      {
        "chartKind": "line",
        "channels": {
          "x": "score",
          "y": "code"
        },
        "reasons": {
          "x": "the x of a line takes a number, a date, a string or a boolean; \"score\" is continuous — it carries an order of its own, and x is an ordered axis; a category has no order to read along one",
          "y": "the y of a line takes a number; no rule in this policy names \"code\" for y — it is offered among the columns no rule names, in the order the table lists them"
        },
        "cost": 1
      },
      {
        "chartKind": "line",
        "channels": {
          "x": "code",
          "y": "score"
        },
        "reasons": {
          "x": "the x of a line takes a number, a date, a string or a boolean; no rule in this policy names \"code\" for x — it is offered among the columns no rule names, in the order the table lists them",
          "y": "the y of a line takes a number; \"score\" is continuous — it carries an order of its own, and y is an ordered axis; a category has no order to read along one"
        },
        "cost": 1
      },
      {
        "chartKind": "scatter",
        "channels": {
          "x": "score",
          "y": "code"
        },
        "reasons": {
          "x": "the x of a scatter takes a number or a date; \"score\" is continuous — it carries an order of its own, and x is an ordered axis; a category has no order to read along one",
          "y": "the y of a scatter takes a number or a date; no rule in this policy names \"code\" for y — it is offered among the columns no rule names, in the order the table lists them"
        },
        "cost": 1
      },
      {
        "chartKind": "scatter",
        "channels": {
          "x": "code",
          "y": "score"
        },
        "reasons": {
          "x": "the x of a scatter takes a number or a date; no rule in this policy names \"code\" for x — it is offered among the columns no rule names, in the order the table lists them",
          "y": "the y of a scatter takes a number or a date; \"score\" is continuous — it carries an order of its own, and y is an ordered axis; a category has no order to read along one"
        },
        "cost": 1
      },
      {
        "chartKind": "point",
        "channels": {
          "x": "score",
          "y": "code"
        },
        "reasons": {
          "x": "the x of a point takes a number or a date; \"score\" is continuous — it carries an order of its own, and x is an ordered axis; a category has no order to read along one",
          "y": "the y of a point takes a number or a date; no rule in this policy names \"code\" for y — it is offered among the columns no rule names, in the order the table lists them"
        },
        "cost": 1
      }
    ],
    "notEnumerated": [
      "18 proposals were found and the first 8 came back — ask for a larger limit to see the rest"
    ]
  },
  {
    "proposals": [
      {
        "chartKind": "histogram",
        "channels": {
          "x": "mass"
        },
        "reasons": {
          "x": "the x of a histogram takes a number or a date; \"mass\" is continuous — it carries an order of its own, and x is an ordered axis; a category has no order to read along one"
        },
        "cost": 0
      },
      {
        "chartKind": "bar",
        "channels": {
          "x": "kind",
          "y": "mass"
        },
        "reasons": {
          "x": "the x of a bar takes a discrete column; no rule in this policy names \"kind\" for x — it is offered among the columns no rule names, in the order the table lists them",
          "y": "the y of a bar takes a number; \"mass\" is continuous — it carries an order of its own, and y is an ordered axis; a category has no order to read along one"
        },
        "cost": 0
      },
      {
        "chartKind": "boxplot",
        "channels": {
          "x": "kind",
          "y": "mass"
        },
        "reasons": {
          "x": "the x of a boxplot takes a discrete column; no rule in this policy names \"kind\" for x — it is offered among the columns no rule names, in the order the table lists them",
          "y": "the y of a boxplot takes a number; \"mass\" is continuous — it carries an order of its own, and y is an ordered axis; a category has no order to read along one"
        },
        "cost": 0
      },
      {
        "chartKind": "line",
        "channels": {
          "x": "mass",
          "y": "length"
        },
        "reasons": {
          "x": "the x of a line takes a number, a date, a string or a boolean; \"mass\" is continuous — it carries an order of its own, and x is an ordered axis; a category has no order to read along one",
          "y": "the y of a line takes a number; \"length\" is continuous — it carries an order of its own, and y is an ordered axis; a category has no order to read along one"
        },
        "cost": 1
      },
      {
        "chartKind": "line",
        "channels": {
          "x": "length",
          "y": "mass"
        },
        "reasons": {
          "x": "the x of a line takes a number, a date, a string or a boolean; \"length\" is continuous — it carries an order of its own, and x is an ordered axis; a category has no order to read along one",
          "y": "the y of a line takes a number; \"mass\" is continuous — it carries an order of its own, and y is an ordered axis; a category has no order to read along one"
        },
        "cost": 1
      },
      {
        "chartKind": "scatter",
        "channels": {
          "x": "mass",
          "y": "length"
        },
        "reasons": {
          "x": "the x of a scatter takes a number or a date; \"mass\" is continuous — it carries an order of its own, and x is an ordered axis; a category has no order to read along one",
          "y": "the y of a scatter takes a number or a date; \"length\" is continuous — it carries an order of its own, and y is an ordered axis; a category has no order to read along one"
        },
        "cost": 1
      },
      {
        "chartKind": "scatter",
        "channels": {
          "x": "length",
          "y": "mass"
        },
        "reasons": {
          "x": "the x of a scatter takes a number or a date; \"length\" is continuous — it carries an order of its own, and x is an ordered axis; a category has no order to read along one",
          "y": "the y of a scatter takes a number or a date; \"mass\" is continuous — it carries an order of its own, and y is an ordered axis; a category has no order to read along one"
        },
        "cost": 1
      },
      {
        "chartKind": "point",
        "channels": {
          "x": "mass",
          "y": "length"
        },
        "reasons": {
          "x": "the x of a point takes a number or a date; \"mass\" is continuous — it carries an order of its own, and x is an ordered axis; a category has no order to read along one",
          "y": "the y of a point takes a number or a date; \"length\" is continuous — it carries an order of its own, and y is an ordered axis; a category has no order to read along one"
        },
        "cost": 1
      }
    ],
    "notEnumerated": [
      "24 proposals were found and the first 8 came back — ask for a larger limit to see the rest"
    ]
  },
  {
    "proposals": [
      {
        "chartKind": "line",
        "channels": {
          "x": "week",
          "y": "cases"
        },
        "reasons": {
          "x": "the x of a line takes a number, a date, a string or a boolean; \"week\" is a date and x is an ordered axis — time is the thing an axis reads best",
          "y": "the y of a line takes a number; \"cases\" is a declared measure, and y carries a magnitude"
        },
        "cost": 0
      },
      {
        "chartKind": "histogram",
        "channels": {
          "x": "week"
        },
        "reasons": {
          "x": "the x of a histogram takes a number or a date; \"week\" is a date and x is an ordered axis — time is the thing an axis reads best"
        },
        "cost": 0
      },
      {
        "chartKind": "bar",
        "channels": {
          "x": "jurisdiction",
          "y": "cases"
        },
        "reasons": {
          "x": "the x of a bar takes a discrete column; no rule in this policy names \"jurisdiction\" for x — it is offered among the columns no rule names, in the order the table lists them",
          "y": "the y of a bar takes a number; \"cases\" is a declared measure, and y carries a magnitude"
        },
        "cost": 0
      },
      {
        "chartKind": "boxplot",
        "channels": {
          "x": "jurisdiction",
          "y": "cases"
        },
        "reasons": {
          "x": "the x of a boxplot takes a discrete column; no rule in this policy names \"jurisdiction\" for x — it is offered among the columns no rule names, in the order the table lists them",
          "y": "the y of a boxplot takes a number; \"cases\" is a declared measure, and y carries a magnitude"
        },
        "cost": 0
      },
      {
        "chartKind": "scatter",
        "channels": {
          "x": "week",
          "y": "cases"
        },
        "reasons": {
          "x": "the x of a scatter takes a number or a date; \"week\" is a date and x is an ordered axis — time is the thing an axis reads best",
          "y": "the y of a scatter takes a number or a date; \"cases\" is a declared measure, and y carries a magnitude"
        },
        "cost": 1
      },
      {
        "chartKind": "scatter",
        "channels": {
          "x": "cases",
          "y": "week"
        },
        "reasons": {
          "x": "the x of a scatter takes a number or a date; \"cases\" is a declared measure, and x carries a magnitude",
          "y": "the y of a scatter takes a number or a date; \"week\" is a date and y is an ordered axis — time is the thing an axis reads best"
        },
        "cost": 1
      },
      {
        "chartKind": "point",
        "channels": {
          "x": "week",
          "y": "cases"
        },
        "reasons": {
          "x": "the x of a point takes a number or a date; \"week\" is a date and x is an ordered axis — time is the thing an axis reads best",
          "y": "the y of a point takes a number or a date; \"cases\" is a declared measure, and y carries a magnitude"
        },
        "cost": 1
      },
      {
        "chartKind": "point",
        "channels": {
          "x": "cases",
          "y": "week"
        },
        "reasons": {
          "x": "the x of a point takes a number or a date; \"cases\" is a declared measure, and x carries a magnitude",
          "y": "the y of a point takes a number or a date; \"week\" is a date and y is an ordered axis — time is the thing an axis reads best"
        },
        "cost": 1
      }
    ],
    "notEnumerated": [
      "10 proposals were found and the first 8 came back — ask for a larger limit to see the rest"
    ]
  },
  {
    "proposals": [
      {
        "chartKind": "histogram",
        "channels": {
          "x": "c"
        },
        "reasons": {
          "x": "the x of a histogram takes a number or a date; \"c\" is continuous — it carries an order of its own, and x is an ordered axis; a category has no order to read along one"
        },
        "cost": 0
      },
      {
        "chartKind": "bar",
        "channels": {
          "x": "a",
          "y": "c"
        },
        "reasons": {
          "x": "the x of a bar takes a discrete column; no rule in this policy names \"a\" for x — it is offered among the columns no rule names, in the order the table lists them",
          "y": "the y of a bar takes a number; \"c\" is continuous — it carries an order of its own, and y is an ordered axis; a category has no order to read along one"
        },
        "cost": 0
      },
      {
        "chartKind": "boxplot",
        "channels": {
          "x": "a",
          "y": "c"
        },
        "reasons": {
          "x": "the x of a boxplot takes a discrete column; no rule in this policy names \"a\" for x — it is offered among the columns no rule names, in the order the table lists them",
          "y": "the y of a boxplot takes a number; \"c\" is continuous — it carries an order of its own, and y is an ordered axis; a category has no order to read along one"
        },
        "cost": 0
      },
      {
        "chartKind": "line",
        "channels": {
          "x": "c",
          "y": "a"
        },
        "reasons": {
          "x": "the x of a line takes a number, a date, a string or a boolean; \"c\" is continuous — it carries an order of its own, and x is an ordered axis; a category has no order to read along one",
          "y": "the y of a line takes a number; no rule in this policy names \"a\" for y — it is offered among the columns no rule names, in the order the table lists them"
        },
        "cost": 1
      },
      {
        "chartKind": "line",
        "channels": {
          "x": "a",
          "y": "c"
        },
        "reasons": {
          "x": "the x of a line takes a number, a date, a string or a boolean; no rule in this policy names \"a\" for x — it is offered among the columns no rule names, in the order the table lists them",
          "y": "the y of a line takes a number; \"c\" is continuous — it carries an order of its own, and y is an ordered axis; a category has no order to read along one"
        },
        "cost": 1
      },
      {
        "chartKind": "scatter",
        "channels": {
          "x": "c",
          "y": "a"
        },
        "reasons": {
          "x": "the x of a scatter takes a number or a date; \"c\" is continuous — it carries an order of its own, and x is an ordered axis; a category has no order to read along one",
          "y": "the y of a scatter takes a number or a date; no rule in this policy names \"a\" for y — it is offered among the columns no rule names, in the order the table lists them"
        },
        "cost": 1
      },
      {
        "chartKind": "scatter",
        "channels": {
          "x": "a",
          "y": "c"
        },
        "reasons": {
          "x": "the x of a scatter takes a number or a date; no rule in this policy names \"a\" for x — it is offered among the columns no rule names, in the order the table lists them",
          "y": "the y of a scatter takes a number or a date; \"c\" is continuous — it carries an order of its own, and y is an ordered axis; a category has no order to read along one"
        },
        "cost": 1
      },
      {
        "chartKind": "point",
        "channels": {
          "x": "c",
          "y": "a"
        },
        "reasons": {
          "x": "the x of a point takes a number or a date; \"c\" is continuous — it carries an order of its own, and x is an ordered axis; a category has no order to read along one",
          "y": "the y of a point takes a number or a date; no rule in this policy names \"a\" for y — it is offered among the columns no rule names, in the order the table lists them"
        },
        "cost": 1
      }
    ],
    "notEnumerated": [
      "31 proposals were found and the first 8 came back — ask for a larger limit to see the rest"
    ]
  },
  {
    "proposals": [
      {
        "chartKind": "histogram",
        "channels": {
          "x": "n"
        },
        "reasons": {
          "x": "the x of a histogram takes a number or a date; \"n\" is continuous — it carries an order of its own, and x is an ordered axis; a category has no order to read along one"
        },
        "cost": 0
      }
    ],
    "notEnumerated": []
  },
  {
    "proposals": [
      {
        "chartKind": "histogram",
        "channels": {
          "x": "a"
        },
        "reasons": {
          "x": "the x of a histogram takes a number or a date; \"a\" is continuous — it carries an order of its own, and x is an ordered axis; a category has no order to read along one"
        },
        "cost": 0
      },
      {
        "chartKind": "bar",
        "channels": {
          "x": "s",
          "y": "a"
        },
        "reasons": {
          "x": "the x of a bar takes a discrete column; no rule in this policy names \"s\" for x — it is offered among the columns no rule names, in the order the table lists them",
          "y": "the y of a bar takes a number; \"a\" is continuous — it carries an order of its own, and y is an ordered axis; a category has no order to read along one"
        },
        "cost": 0
      },
      {
        "chartKind": "boxplot",
        "channels": {
          "x": "s",
          "y": "a"
        },
        "reasons": {
          "x": "the x of a boxplot takes a discrete column; no rule in this policy names \"s\" for x — it is offered among the columns no rule names, in the order the table lists them",
          "y": "the y of a boxplot takes a number; \"a\" is continuous — it carries an order of its own, and y is an ordered axis; a category has no order to read along one"
        },
        "cost": 0
      },
      {
        "chartKind": "line",
        "channels": {
          "x": "a",
          "y": "b"
        },
        "reasons": {
          "x": "the x of a line takes a number, a date, a string or a boolean; \"a\" is continuous — it carries an order of its own, and x is an ordered axis; a category has no order to read along one",
          "y": "the y of a line takes a number; \"b\" is continuous — it carries an order of its own, and y is an ordered axis; a category has no order to read along one"
        },
        "cost": 1
      },
      {
        "chartKind": "line",
        "channels": {
          "x": "b",
          "y": "a"
        },
        "reasons": {
          "x": "the x of a line takes a number, a date, a string or a boolean; \"b\" is continuous — it carries an order of its own, and x is an ordered axis; a category has no order to read along one",
          "y": "the y of a line takes a number; \"a\" is continuous — it carries an order of its own, and y is an ordered axis; a category has no order to read along one"
        },
        "cost": 1
      },
      {
        "chartKind": "scatter",
        "channels": {
          "x": "a",
          "y": "b"
        },
        "reasons": {
          "x": "the x of a scatter takes a number or a date; \"a\" is continuous — it carries an order of its own, and x is an ordered axis; a category has no order to read along one",
          "y": "the y of a scatter takes a number or a date; \"b\" is continuous — it carries an order of its own, and y is an ordered axis; a category has no order to read along one"
        },
        "cost": 1
      },
      {
        "chartKind": "scatter",
        "channels": {
          "x": "b",
          "y": "a"
        },
        "reasons": {
          "x": "the x of a scatter takes a number or a date; \"b\" is continuous — it carries an order of its own, and x is an ordered axis; a category has no order to read along one",
          "y": "the y of a scatter takes a number or a date; \"a\" is continuous — it carries an order of its own, and y is an ordered axis; a category has no order to read along one"
        },
        "cost": 1
      },
      {
        "chartKind": "point",
        "channels": {
          "x": "a",
          "y": "b"
        },
        "reasons": {
          "x": "the x of a point takes a number or a date; \"a\" is continuous — it carries an order of its own, and x is an ordered axis; a category has no order to read along one",
          "y": "the y of a point takes a number or a date; \"b\" is continuous — it carries an order of its own, and y is an ordered axis; a category has no order to read along one"
        },
        "cost": 1
      }
    ],
    "notEnumerated": [
      "the x of a line had 10 columns that fit, and only the first 4 were built into a proposal — the recommender’s own order decided which",
      "the y of a line had 5 columns that fit, and only the first 4 were built into a proposal — the recommender’s own order decided which",
      "the x of a scatter had 5 columns that fit, and only the first 4 were built into a proposal — the recommender’s own order decided which",
      "the y of a scatter had 5 columns that fit, and only the first 4 were built into a proposal — the recommender’s own order decided which",
      "the x of a point had 5 columns that fit, and only the first 4 were built into a proposal — the recommender’s own order decided which",
      "the y of a point had 5 columns that fit, and only the first 4 were built into a proposal — the recommender’s own order decided which",
      "the x of a histogram had 5 columns that fit, and only the first 4 were built into a proposal — the recommender’s own order decided which",
      "the x of a bar had 5 columns that fit, and only the first 4 were built into a proposal — the recommender’s own order decided which",
      "the y of a bar had 5 columns that fit, and only the first 4 were built into a proposal — the recommender’s own order decided which",
      "the x of a heatmap had 5 columns that fit, and only the first 4 were built into a proposal — the recommender’s own order decided which",
      "the y of a heatmap had 5 columns that fit, and only the first 4 were built into a proposal — the recommender’s own order decided which",
      "the color of a heatmap had 5 columns that fit, and only the first 4 were built into a proposal — the recommender’s own order decided which",
      "the x of a boxplot had 5 columns that fit, and only the first 4 were built into a proposal — the recommender’s own order decided which",
      "the y of a boxplot had 5 columns that fit, and only the first 4 were built into a proposal — the recommender’s own order decided which",
      "52 proposals were found and the first 8 came back — ask for a larger limit to see the rest"
    ]
  }
];
