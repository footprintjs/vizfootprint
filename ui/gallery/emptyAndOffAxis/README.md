# Empty charts and ranges past the drawn axis

The browser test mounts a scatter with no rows and checks that it draws no tick and that its note is laid out inside the chart. It then mounts a scatter and a histogram whose recorded range lies past the high end of the drawn axis. It checks that the marker for that end is laid out inside the chart, that Tab reaches the first thumb, that the arrow keys move an end in data units and Enter lands it with the other bound exactly as recorded, and that Delete clears the range.
