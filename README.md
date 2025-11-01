# Flux Browser

A minimal, sleek desktop web browser built with Electron.

## Features

- 🚀 Clean, modern UI with minimal design
- 🔒 Secure by default (contextIsolation, sandbox, no nodeIntegration)
- 🔍 Address bar with search support
- ⬅️ ➡️ Back/Forward navigation
- 🔄 Reload functionality
- 📱 Responsive design
- 🎨 Light, modern theme

## Getting Started

### Prerequisites

- Node.js (v16 or higher recommended)
- npm (comes with Node.js)

### Installation

1. Install dependencies:
```bash
npm install
```

### Running the App

Start Flux Browser:
```bash
npm start
```

## Project Structure

```
Flux/
├── package.json      # App metadata and dependencies
├── main.js          # Electron main process (window management)
├── preload.js       # Secure IPC bridge
├── index.html       # Toolbar UI
├── renderer.js      # UI logic and event handlers
└── README.md        # This file
```

## How It Works

### Security Architecture

Flux Browser follows Electron security best practices:

- **contextIsolation**: Enabled - Isolates preload script from webpage context
- **nodeIntegration**: Disabled - Prevents webpages from accessing Node.js
- **sandbox**: Enabled - Runs renderer in sandboxed environment

### Components

1. **Main Process (main.js)**: Manages the application lifecycle, creates windows, and handles BrowserView
2. **Preload Script (preload.js)**: Safely exposes IPC methods to the renderer
3. **Renderer Process (renderer.js)**: Handles UI interactions and navigation
4. **Toolbar UI (index.html)**: The visual interface with address bar and controls

### Navigation

- Enter URLs directly in the address bar
- Searches without protocol prefix are sent to Google
- Automatic HTTPS prefix for domain names
- Back/Forward buttons update based on navigation history

## Customization

### Changing the Initial Page

Edit `main.js`, line 56:
```javascript
browserView.webContents.loadURL('https://your-url-here.com');
```

### Adjusting Toolbar Height

Edit `main.js`, line 85 and `index.html` CSS:
```javascript
const toolbarHeight = 60; // Change this value
```

### Styling

All styles are in `index.html` within the `<style>` tag. Modify colors, sizes, and effects to customize the look.

## License

MIT
