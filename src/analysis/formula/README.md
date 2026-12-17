# Formula grammar

[Tokens](tokens.ts) carry source positions into the [parser](parser.ts). The [grammar](grammar.ts) defines the accepted functions and tree shape. [Evaluation](evaluate.ts) reads a row by name and represents missing arithmetic as a null value. Use the [analysis adapter](analysis.ts) to write a column through FootPrintJS.

The formula tests in `../formula.test.ts` cover syntax and refusals. The row test in `evaluate.test.ts` checks that a parsed expression can safely move between rows.
