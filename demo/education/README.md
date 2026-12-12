# UAE education explorer

Run `npm run demo` from the built checkout and open [/education](http://localhost:5180/education). To make a portable page, run `node demo/education/build.mjs education.html`. The page works offline. Source links are optional.

- [School Explorer](https://www.mohesr.gov.ae/EN/OpenData/Pages/home.aspx) supplies six school-sector totals. The page gives no academic year for those figures. A ratio of students to teachers cannot establish class size.
- [UAE.Stat](https://uaestat.fcsc.gov.ae/vis?df%5Bag%5D=FCSA&df%5Bds%5D=FCSC-RDS&df%5Bid%5D=DF_HE_GRADUATES&df%5Bvs%5D=2.3.0&lc=en) supplies national counts of new higher education graduates. The local table contains 2020–2024, broken down by gender and ten fields. Its tests independently check published totals.

Choose a measure, select a bar, then use **Show my selection**. On Higher education, try **2020** and **ICT**. The guide reads the current chart, points to the 3,215 mark and leaves the year unchanged. The comparison button uses the first and last visible years. The guide uses a small local set of rules. It sends no data to a model.

The [integration guide](../../skills/vizfootprint/references/integration.md) shows how to use the same tools with an agent. Keep school and higher-education scopes separate.
