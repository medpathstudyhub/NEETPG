# Permanent Daily Quiz history storage

This directory documents the permanent history contract. Do not commit live publication records or secrets here. Production records belong in an authenticated central database/API, with backups and append-only audit events. See [architecture and history design](../docs/architecture-and-history.md).

The current localStorage history in the browser prototype is temporary and device-specific; it is not the permanent register.
