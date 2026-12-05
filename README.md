# n8n-nodes-trainingtrackerhq

Official [n8n](https://n8n.io/) community node for [TrainingTrackerHQ](https://trainingtrackerhq.com) — employee training, certification, and compliance renewal tracking for operations, EHS, and HR teams.

## Operations

- **Expiring Certification -> Get Many**: Fetch approved employee certifications expiring within a configurable lead-time window (`days` 1–365, optional `includeExpired`, automatic cursor pagination).
- **Training Completion -> Create**: Log an approved training record by employee email/ID and training item dropdown/name/ID, with optional `requestId` idempotency to prevent duplicates on workflow retries.
- **Employee -> Find by Email / Get Many**: Look up active (or all) employees by email or list your workspace directory.
- **Training Item -> Get Many**: List training items and certifications configured in your workspace.

## Prerequisites

1. A [TrainingTrackerHQ](https://trainingtrackerhq.com) workspace on a Team or Business plan (or active free trial).
2. A workspace API key (starting with `tthq_live_`) created in **Studio -> Settings -> Integrations**.

See the [TrainingTrackerHQ API & Integration Setup Guide](https://trainingtrackerhq.com/integrations/zapier) for endpoint details and error codes.

## Installation

Install directly from **Settings -> Community Nodes** in n8n:

```text
n8n-nodes-trainingtrackerhq
```

## Credentials

Select **TrainingTrackerHQ API** in n8n and paste your `tthq_live_...` Bearer API key. n8n verifies the credential against `GET https://trainingtrackerhq.com/api/v1/me`.

## Support & Resources

- Website: https://trainingtrackerhq.com
- Integration Documentation: https://trainingtrackerhq.com/integrations/zapier
- Security Overview: https://trainingtrackerhq.com/security
- Support: support@trainingtrackerhq.com

## License

[MIT](LICENSE.md)
