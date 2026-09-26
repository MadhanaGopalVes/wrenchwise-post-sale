# WrenchWise Post-Sale

Internal EdTech post-sale operations platform for moving a confirmed sale through onboarding, TrainerCentral activation, communication, and manual collection tracking.

## Product boundaries

- The application is the source of truth; email is notification and communication.
- Sales submits structured data through the application. There is no AI email parser.
- Payments are entered manually. There is no Razorpay integration.
- TrainerCentral remains the LMS; this application provisions and tracks access.
- Zoho remains the mail provider; this application sends and records communication.
- Build as one modular application and one PostgreSQL database.

## Development

```bash
npm install
copy .env.example .env.local
npm run dev
```

See [Product](docs/PRODUCT.md), [Architecture](docs/ARCHITECTURE.md), [Rules](docs/RULES.md), [Runbook](docs/RUNBOOK.md), and [Changelog](docs/CHANGELOG.md).
