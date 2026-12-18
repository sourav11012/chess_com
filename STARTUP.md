# Start the app

Install Node.js 22 and pnpm 10, then run this command from the project root:

```sh
./start.sh
```

The script installs missing dependencies, starts the backend on port 3000, and starts the frontend on port 3001.
Open http://localhost:3001.
Press Ctrl+C to stop both services.
If either service exits, the script stops the other and returns the exiting service's status.
You can also run the script by its full path from another directory.

The first dependency installation needs internet access.
After changing package files, run `npm ci` in `backend` and `pnpm install --frozen-lockfile` in `frontend` to refresh dependencies.
Both ports must be available.
The bundled Stockfish binary requires an Apple Silicon Mac; other platforms need a compatible engine.

Run the startup checks with:

```sh
node --test start.test.js
```
