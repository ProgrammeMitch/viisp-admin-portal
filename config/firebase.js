const admin = require('firebase-admin');
const path = require('path');
require('dotenv').config();

// Point directly to the secure JSON key we downloaded
const serviceAccount = require(path.join(__dirname, '../firebase-service-account.json'));

// Initialize the Firebase Admin Engine
admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
    storageBucket: process.env.FIREBASE_BUCKET_NAME
});

// Grab the storage bucket instance
const bucket = admin.storage().bucket();

module.exports = { bucket };