/**
 * A LOG AND A DEFINITION WRITTEN BEFORE KEYED COLUMNS AND RECEIPTS EXISTED —
 * byte for byte as the build before them wrote them (a `derive` act over a
 * table with a declared key), so `keyedColumn.session.test.ts` can show they
 * read exactly as before.
 */

/** The definition, as JSON text. */
export const OLD_DEFINITION_TEXT = "{\"data\":{\"cells\":{\"rows\":[{\"id\":\"a\",\"cases\":120,\"population\":60},{\"id\":\"b\",\"cases\":30,\"population\":15},{\"id\":\"c\",\"cases\":45,\"population\":0}],\"key\":\"id\"}},\"actors\":{\"grid\":{\"actor\":\"user\",\"label\":\"The grid\"}},\"defaultTable\":\"cells\",\"analyses\":{\"rate\":{\"builtin\":\"derive\",\"table\":\"cells\",\"name\":\"rate\",\"column\":{\"ops\":1,\"kind\":\"row\",\"expr\":{\"op\":\"div\",\"args\":[{\"col\":\"cases\"},{\"col\":\"population\"}]}}}}}";

/** The log that definition's session wrote after one `derive` act, as JSON text. */
export const OLD_LOG_TEXT = "[{\"id\":\"s1\",\"parent\":null,\"viewId\":\"analysis:rate\",\"actorMeta\":{\"actor\":\"system\"},\"kind\":\"point\",\"field\":\"__analysis__\",\"value\":{\"id\":\"rate\",\"table\":\"cells\",\"def\":{\"builtin\":\"derive\",\"table\":\"cells\",\"name\":\"rate\",\"column\":{\"ops\":1,\"kind\":\"row\",\"expr\":{\"op\":\"div\",\"args\":[{\"col\":\"cases\"},{\"col\":\"population\"}]}},\"id\":\"rate\"}},\"clientViewIds\":[\"analysis:rate\"],\"predicateSQL\":\"(\\\"__analysis__\\\" IN ([object Object]))\",\"cause\":{\"requestedBy\":\"user\",\"computedBy\":\"system\",\"intent\":\"old log\"},\"ts\":0}]";

/** What that session read back for the derived column. */
export const OLD_ROWS = [{"id": "a", "rate": 2}, {"id": "b", "rate": 2}, {"id": "c", "rate": null}] as const;
