# QR Code Generator Service

A web service built with Node.js and Express.js for generating QR codes.

## Features

- Web interface to input data and generate QR codes
- REST API endpoints for QR code generation
- Generates QR codes as data URLs or PNG images

## Requirements

- Node.js 12+
- npm

## Installation

1. Install dependencies:
   ```
   npm install
   ```

## Usage

1. Install dependencies:
   ```
   npm install
   ```

2. Create a `.env` file in the project root with your MongoDB connection string. For example:
   ```env
   MONGODB_URI=mongodb://127.0.0.1:27017
   DB_NAME=qr-code-db
   PORT=3000
   ```

3. Start the server:
   ```
   npm start
   ```

4. Open your browser and go to `http://localhost:3000`

5. **For WhatsApp QR Codes**: Use the Custom QR Code section with a URL like `https://wa.me/1234567890` (replace with the phone number). When scanned, it will open WhatsApp chat with that number.

6. **For Contact QR Codes**: Use the Quick Contact section to generate vCard QR codes that can be scanned to add contacts.

7. Click on generated QR code images that contain URLs to open them in a new tab.

## API Endpoints

- `GET /generate?data=<text>`: Returns QR code as a JSON object with a data URL and saves the request into MongoDB
- `GET /generate-image?data=<text>`: Returns QR code as a PNG image and saves the request into MongoDB
- `POST /api/requests`: Creates a new record in MongoDB and returns either a data URL or PNG image. Use `requestType` in the JSON body to choose `dataurl` or `image`
- `GET /api/requests`: Returns the most recent 100 saved QR code requests
- `GET /api/requests/:id`: Returns a specific saved request by MongoDB id
- `PUT /api/requests/:id`: Updates the saved request data for a given id
- `DELETE /api/requests/:id`: Deletes a saved request by id

Example API usage:
```
curl "http://localhost:3000/generate?data=Hello%20World"
```

## Troubleshooting

- Ensure Node.js and npm are installed
- Check that port 3000 is not in use
- If dependencies fail to install, try clearing npm cache: `npm cache clean --force`