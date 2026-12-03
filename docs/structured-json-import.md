# Structured JSON import (version 1)

Import laboratory results locally from the Reports import screen using **Import structured JSON**. No API key or AI service is needed. Review every row against the original report before confirming it.

```json
{
  "schemaVersion": 1,
  "reports": [
    {
      "source": "Example report",
      "sampleDate": "2025-01-02",
      "reportDate": "2025-01-03",
      "lab": "Example Laboratory",
      "results": [
        {
          "nameAsPrinted": "Hemoglobin",
          "valuePrinted": "15.2",
          "unitPrinted": "g/dL",
          "rangePrinted": "12.3 - 17.7",
          "flagPrinted": ""
        }
      ]
    }
  ]
}
```

`schemaVersion` must be the number 1. `reports` and each report's `results` must be nonempty arrays. Result names and values are required nonempty strings. All other fields shown are optional strings or null. `receiptDate` is also optional on a report; `note` is optional on a result. Dates must be real ISO calendar dates (YYYY-MM-DD, 1900–2100). Missing sample dates must be supplied in review; report/receipt dates are not substituted. Values may be qualitative text or numbers with comparison operators. Use decimal points and no digit grouping in numeric values and ranges; do not put units in the value cell. The UI asks for specimen type and allows review of individual rows. Source, report/receipt dates and notes are shown during review but are not stored as report metadata. Original documents are not imported. Limits: 10 MB per file, 10,000 results per file, 300 per report, 200 characters per standard text field, 1,000 for source and 10,000 for note. The format is not a vault backup.
