#!/bin/bash

# This script automates the entire setup for the vulnerable Node.js application.
# It must be run with sudo privileges.

# --- Header and Sudo Check ---
echo "-------------------------------------------"
echo "Vulnerable Web App - Automated Setup Script"
echo "-------------------------------------------"
echo ""

if [ "$EUID" -ne 0 ]; then
  echo "[!] ERROR: Please run this script with sudo."
  echo "    Usage: sudo ./setup.sh"
  exit 1
fi


# --- Step 1: Install System Dependencies ---
echo "[+] Updating package lists..."
apt update

echo "[+] Installing Node.js, npm, Python, Pip, and PostgreSQL..."
apt install -y nodejs npm python3 python3-pip postgresql postgresql-contrib

# Check if installation was successful
if ! command -v node &> /dev/null || ! command -v psql &> /dev/null; then
    echo "[!] Critical dependencies (Node.js or PostgreSQL) failed to install. Aborting."
    exit 1
fi
echo "[+] System dependencies installed successfully."
echo ""


# --- Step 2: Configure PostgreSQL ---
echo "[+] Starting and enabling PostgreSQL service..."
systemctl start postgresql
systemctl enable postgresql

echo "[+] Configuring PostgreSQL database and user..."

# Use a 'heredoc' to execute a block of SQL commands as the 'postgres' user.
# This drops any existing user/database to allow the script to be rerun safely.
sudo -u postgres psql << EOSQL
-- Drop user and database if they exist to allow for a clean rerun
DROP DATABASE IF EXISTS webapp_db;
DROP USER IF EXISTS app_user;

-- Create the user and database
CREATE USER app_user WITH PASSWORD 'password123';
CREATE DATABASE webapp_db OWNER app_user;
EOSQL

# Check if the previous command was successful
if [ $? -ne 0 ]; then
    echo "[!] Error setting up PostgreSQL user and database. Aborting."
    exit 1
fi

echo "[+] Creating 'users' table in the database..."
# Connect to the new database and create the required table and user.
sudo -u postgres psql -d webapp_db << EOSQL
CREATE TABLE users (
    id SERIAL PRIMARY KEY,
    username VARCHAR(100) NOT NULL,
    password VARCHAR(100) NOT NULL
);

INSERT INTO users (username, password) VALUES ('admin', 'adminpass');
EOSQL

if [ $? -ne 0 ]; then
    echo "[!] Error creating tables in the database. Aborting."
    exit 1
fi

echo "[+] PostgreSQL setup complete."
echo ""


# --- Step 3: Install Project-Specific Dependencies ---
echo "[+] Installing Node.js project dependencies via npm..."
# Check for package.json before running npm install
if [ -f "package.json" ]; then
    npm install
else
    echo "[!] ERROR: 'package.json' not found! Make sure this script is in the project root directory."
    exit 1
fi

echo "[+] Installing Python dependencies for the pentester via pip..."
pip install requests beautifulsoup4

echo "[+] Project dependencies installed successfully."
echo ""


# --- Final Instructions ---
echo "-------------------------------------------"
echo "✅ SETUP COMPLETE!"
echo "-------------------------------------------"
echo ""
echo "The entire environment has been configured."
echo "To run the application, you now need to open two separate terminals in this directory."
echo ""
echo "IN TERMINAL 1 (run the backend server):"
echo "  node server.js"
echo ""
echo "IN TERMINAL 2 (run the automated scanner):"
echo "  python3 pentester.py"
echo ""
echo "You can access the web application in your browser at http://localhost:3000"
echo ""
```

---
### How Your Professor Will Use It

1.  **Place the File:** Your professor should have the entire `vulnerable-node-app` folder, with this `setup.sh` script inside the main directory alongside `server.js` and the other files.

2.  **Make it Executable:** They will need to run this command once to give the script permission to run:
    ```bash
    chmod +x setup.sh
    ```

3.  **Run the Script:** They will execute the script with `sudo`:
    ```bash
    sudo ./setup.sh
    
