# Formula grammar

[Tokens](../../analysis/formula/tokens.ts) carry source positions into the [parser](../../analysis/formula/parser.ts). The [grammar](../../analysis/formula/grammar.ts) defines the accepted functions and tree shape. [Evaluation](evaluate.ts) reads a row by name and represents missing arithmetic as a null value. Use the [analysis adapter](analysis.ts) to write a column through FootPrintJS.

The formula tests in `./formula.test.ts` cover syntax and refusals. The row test in `evaluate.test.ts` checks that a parsed expression can safely move between rows.

## What the parser accepts

The expression `cases / population * 1000` reads one row from one table. A quoted name refers to a column. The parser constructs this tree without evaluating the input as JavaScript.

```text
expression := term (('+' | '-') term)*
term       := unary (('*' | '/') unary)*
unary      := '-' unary | primary
primary    := number | column | call | '(' expression ')'
call       := function '(' expression (',' expression)* ')'
column     := identifier | '"' name '"'
```

Only `abs`, `log`, `round`, `min` and `max` are calls. A map lookup keeps inherited properties out of the function list. Reject assignment, property access, strings, comparisons and unknown calls at parse time, before writing rows. Syntax errors carry a token position.

Every calculation must yield a finite number. An empty cell, text, a date, division by zero or `log(0)` produces `null`. That missing result propagates to the enclosing expression.
