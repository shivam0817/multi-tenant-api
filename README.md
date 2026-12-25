# Multi-Tenant Ticket API

A new local Node.js portfolio demo with two workspaces, admin and reader roles, PostgreSQL queries and an audit trail.

## Run
Install Node.js 24 and npm. Run `npm install`, `npm test`, then `npm start`. The default embedded PostgreSQL engine (PGlite) saves state in local-data. To use a separate PostgreSQL server instead, set DATABASE_URL to a dedicated empty database before starting. Tables are created from schema.sql.

Copy one session key from your local terminal. Use the Authorization header with the value **Bearer YOUR_KEY**. Each key selects a role and workspace on the server. Keys expire on restart.

Example in PowerShell:

```powershell
$key = Read-Host 'North admin key'
$headers = @{Authorization = "Bearer $key"}
$url = 'http://127.0.0.1:4180'
Invoke-RestMethod "$url/tickets" -Method Post -Headers $headers -ContentType application/json -Body '{"title":"Review launch checklist"}'
Invoke-RestMethod "$url/tickets" -Headers $headers
```

| Method | Resource | Access | Input |
|---|---|---|---|
| GET | /tickets | All members | None |
| POST | /tickets | Admin | title string |
| PATCH | /tickets/:id | Admin | closed boolean |
| DELETE | /tickets/:id | Admin | None |
| GET | /audit | Admin | None |

Each write and its audit event execute in one statement. Audit actors represent roles, not individual people. The local identity setup is for demonstrations only. Keep keys private and use a managed identity service before deployment.

## Project flow

```mermaid
flowchart TD
  A[HTTP request] --> B[Resolve workspace and role from session key]
  B --> C{Authorized operation}
  C -->|Read| D[Query tickets in that workspace]
  C -->|Admin write| E[Update ticket and audit history together]
  D --> F[(PostgreSQL or PGlite)]
  E --> F
  F --> G[JSON response]
```
