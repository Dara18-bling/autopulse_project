# AutoPulse

AutoPulse is a vehicle workshop management system with a React web app, a NestJS API, and a MySQL database.

This guide explains how to make a local copy of the project, configure the database, and run AutoPulse in Visual Studio Code. The source code does not include the database or private environment settings; each person creates those locally.

## Requirements

- Visual Studio Code
- Node.js LTS and npm
- MySQL Server and a MySQL client such as MySQL Workbench
- The complete AutoPulse project folder

## Copy or open the project

You need the whole project folder, including `backend`, `frontend`, and the root `README.md`.

- **Download or copy the folder:** Download the repository as a ZIP or copy the complete project folder to a location where you have permission to save files. Extract the ZIP before continuing.
- **Use VS Code to clone it:** In VS Code, open the Command Palette with `Ctrl+Shift+P`, choose **Git: Clone**, enter the repository URL, choose a local folder, then open the cloned project.
- **Open the folder:** In VS Code, choose **File > Open Folder** and select the project root, the folder containing `backend` and `frontend`.

Do not copy only the README or one source file. The backend, frontend, package lock files, and migrations are all needed.

## 1. Create a local MySQL database

Start MySQL Server. In MySQL Workbench or another MySQL client, connect to your local server and run:

```sql
CREATE DATABASE autopulse_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;
```

If you use a different database name, use that same name in `backend/.env` below. The MySQL user configured in that file needs permission to create and update tables in the database.

## 2. Configure environment files

Environment files contain local database credentials and are excluded from Git. Create your own copies from the examples.

From the project root, run these commands in the VS Code terminal:

```powershell
Copy-Item backend/.env.example backend/.env
Copy-Item frontend/.env.example frontend/.env
```

Alternatively, copy each example file in VS Code's Explorer and rename the copies to `.env` in the same folder.

Open `backend/.env` and set the values for your local MySQL server:

```dotenv
PORT=3000
DB_HOST=localhost
DB_PORT=3306
DB_USERNAME=root
DB_PASSWORD=your_local_mysql_password
DB_DATABASE=autopulse_db
JWT_SECRET=replace_with_a_long_random_secret
JWT_EXPIRES_IN=1d
FRONTEND_URL=http://localhost:8443
```

Use your own MySQL username and password. Replace the JWT placeholder with a long, private value. Do not share or commit either `.env` file.

The frontend example normally points to the local API:

```dotenv
VITE_API_BASE_URL=http://localhost:3000/api/v1
```

You can also set the optional `VITE_WORKSHOP_NAME`, `VITE_WORKSHOP_ADDRESS`, `VITE_WORKSHOP_PHONE`, `VITE_WORKSHOP_EMAIL`, and `VITE_WORKSHOP_HOURS` values in `frontend/.env` to customize the landing page.

## 3. Install dependencies

Open two terminals in VS Code using **Terminal > New Terminal**. Run one command in each terminal from the project root:

```powershell
cd backend
npm ci
```

In the second terminal:

```powershell
cd frontend
npm ci
```

`npm ci` installs the exact dependency versions recorded in each folder's lock file.
In Windows PowerShell, if `npm` is blocked by the script execution policy, use `npm.cmd` in these commands instead (for example, `npm.cmd ci`).

## 4. Create the database tables and sample data

In the backend terminal, apply the database migrations:

```powershell
npm run migration:run
```

This creates and updates the tables required by the application. Migrations run explicitly; starting the API does not run them automatically.

To add demonstration users, vehicles, services, and example records, run:

```powershell
npm run seed
```

The seed command skips insertion if it finds the demonstration manager account. To start with an empty database, omit the seed command. Do not run the seed against a database containing data you need to preserve.

## 5. Start AutoPulse

Keep two VS Code terminals open.

In the backend terminal, from the `backend` folder:

```powershell
npm run start:dev
```

In the frontend terminal, from the `frontend` folder:

```powershell
npm run dev
```

Open the URL printed by Vite. The default address is `http://localhost:8443`. The API listens at `http://localhost:3000/api/v1`.

Both terminals must remain running while you use the app. If you change the frontend port or API port, update the corresponding frontend API URL and backend `FRONTEND_URL` so that they agree.

## Demonstration accounts

After running the seed command, use one of these local demonstration accounts:

| Role | Email | Password |
| --- | --- | --- |
| Workshop manager | `manager@autopulse.local` | `Manager123!` |
| Technician | `tech1@autopulse.local` | `Tech123!` |
| Customer | `mia@autopulse.local` | `Customer123!` |

These are development credentials for the seeded demo data. Do not use them for a public deployment.

## Copying an existing database

Copying the project folder does not copy its MySQL data. To move existing records, export the database from the original MySQL server and import that SQL backup into the new server. In MySQL Workbench, use **Server > Data Export** on the original server and **Server > Data Import** on the new server. Create the target database first, select it as the import target, then update `backend/.env` to point to it. Do not overwrite a database that contains data you want to keep.

For a new installation, create an empty database and follow the migration and seed steps above instead.

## Useful commands

Run these from the relevant folder:

| Folder | Command | Purpose |
| --- | --- | --- |
| `backend` | `npm run start:dev` | Start the API in watch mode |
| `backend` | `npm run migration:run` | Apply pending database migrations |
| `backend` | `npm run migration:revert` | Revert the most recent migration; use with care |
| `backend` | `npm run seed` | Add demonstration data to an empty database |
| `backend` | `npm run build` | Build the API |
| `frontend` | `npm run dev` | Start the web app in development mode |
| `frontend` | `npm run build` | Type-check and build the web app |

## Project notes

- The API uses MySQL migrations with TypeORM. `synchronize` is disabled so schema changes are applied through migrations.
- Service image uploads are stored under `backend/uploads/service-images` by default and served from `/uploads`. Set `UPLOAD_DIR` to use a different storage location and `SERVICE_IMAGE_MAX_BYTES` to change the upload limit (default: 5 MiB).
- Reservation availability uses active technicians' configured shifts in the `Asia/Manila` time zone. Seeded shifts are development examples; configure real staff shifts before using the scheduler.
- The searchable Philippines vehicle make and model list is in `frontend/src/data/philippineVehicles.ts`. Choose `Other` in the form to enter a make or model that is not listed.
