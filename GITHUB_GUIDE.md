# GitHub Connect & Workflow Guide

A reusable step-by-step reference for connecting Node.js + React projects (`client/` + `server/`) to GitHub and pushing updates safely.

---

## 1. Connect a New Project to GitHub (First Time)

### Step 1: Create an Empty Repository on GitHub
1. Go to https://github.com/new
2. Enter a **Repository name** (e.g. `NineSaas`, `PoultryV4`).
3. Choose **Private** (recommended for business apps).
4. **Do NOT** check "Add a README", ".gitignore", or "License" (keep it empty).
5. Click **Create repository** and copy the HTTPS URL:
   `https://github.com/abiyunited-debug/<RepoName>.git`

### Step 2: Create a `.gitignore` in the Project Root
Always create `.gitignore` in the **main project root folder** (the folder containing both `client/` and `server/`), **before** running `git add .`:

```gitignore
# Dependencies
node_modules/

# Environment & Secrets
.env
.env.*
!.env.example

# SSL / Certificates
ssl/
*.pem
*.key
*.crt
*.p12

# Build outputs
dist/
build/

# Archives & Exports
*.zip
*.tar
*.tar.gz
*.rar
*.7z
downloads/

# Logs & OS files
*.log
npm-debug.log*
.DS_Store
Thumbs.db
.vscode/
.idea/
```

### Step 3: Initialize, Commit, and Push (Run in Project Root!)
Open PowerShell in the **main project root** (e.g., `d:\AppScript\Enin\NineSaaS` — **NOT** inside `server/`):

```powershell
cd d:\AppScript\Enin\<ProjectFolder>

# 1. Initialize Git repository with default branch 'main'
git init -b main

# 2. Set your Git author name and email (one-time per repo, or add --global for all repos)
git config user.name "Abiy"
git config user.email "abiyunited@gmail.com"

# 3. Link your GitHub repository as 'origin'
git remote add origin https://github.com/abiyunited-debug/<RepoName>.git

# 4. Stage all files (respects .gitignore)
git add .

# 5. Double-check no .env or node_modules are staged
git status

# 6. Create your first commit
git commit -m "Initial commit"

# 7. Push to GitHub and link tracking branch
git push -u origin main
```

> **Note on Login:** Git for Windows uses **Git Credential Manager**. The first time you push on a new PC, a GitHub sign-in window will pop up; after signing in once, future pushes authenticate automatically.

---

## 2. Daily Workflow (Saving & Pushing Updates)

Whenever you edit code and want to save your changes to GitHub:

```powershell
cd d:\AppScript\Enin\NineSaaS

git status
git add .
git commit -m "Short description of what you changed"
git push
```

---

## 3. Download / Update on Another PC or Server (cPanel)

### First time on another machine:
```powershell
git clone https://github.com/abiyunited-debug/NineSaas.git
cd NineSaas

# Install dependencies & create your local server/.env
cd server; npm install
cd ..\client; npm install; npm run build
```

### Pulling latest updates later:
```powershell
cd d:\AppScript\Enin\NineSaaS
git pull
```
*(If `client/` changed, run `cd client; npm run build`. If `server/package.json` changed, run `cd server; npm install`.)*

---

## 4. Helpful Quick Commands

| Goal | Command |
|---|---|
| See which files changed | `git status` |
| See commit history | `git log --oneline -n 10` |
| See connected GitHub URL | `git remote -v` |
| Change GitHub repo URL | `git remote set-url origin https://github.com/abiyunited-debug/<NewRepo>.git` |
| Discard unsaved changes in one file | `git checkout -- path/to/file` |
| Set name/email globally for all repos | `git config --global user.name "Abiy"` and `git config --global user.email "abiyunited@gmail.com"` |
