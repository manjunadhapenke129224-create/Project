require('dotenv').config();
const express = require('express');
const QRCode = require('qrcode');
const path = require('path');
const { MongoClient, ObjectId } = require('mongodb');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcrypt');

const app = express();
const PORT = process.env.PORT || 3000;
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017';
const DB_NAME = process.env.DB_NAME || 'qr-code-db';
const COLLECTION_NAME = 'qr_requests';
const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key-change-this';

const client = new MongoClient(MONGODB_URI);
let qrCollection;
let usersCollection;

async function connectDB() {
  await client.connect();
  const db = client.db(DB_NAME);
  qrCollection = db.collection(COLLECTION_NAME);
  usersCollection = db.collection('users');
  await qrCollection.createIndex({ createdAt: -1 });
  await usersCollection.createIndex({ username: 1 }, { unique: true });
  await usersCollection.createIndex({ email: 1 }, { unique: true });
  console.log(`MongoDB connected to ${MONGODB_URI}/${DB_NAME}`);
}

connectDB().catch((err) => {
  console.error('MongoDB connection failed:', err);
  process.exit(1);
});

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.get('/', (req, res) => {
  res.redirect('/signup.html');
});

app.use(express.static(path.join(__dirname, 'public')));

async function saveRequest(request) {
  const record = {
    data: request.data,
    route: request.route,
    responseType: request.responseType,
    status: request.status,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
  const result = await qrCollection.insertOne(record);
  return { _id: result.insertedId, ...record };
}

app.get('/generate', async (req, res) => {
  const data = req.query.data?.trim() || 'Hello World';

  try {
    const qrCodeDataURL = await QRCode.toDataURL(data, {
      width: 450,
      margin: 2,
    });
    await saveRequest({
      data,
      route: '/generate',
      responseType: 'dataurl',
      status: 'success',
    });
    res.json({ qrCode: qrCodeDataURL });
  } catch (err) {
    await saveRequest({
      data,
      route: '/generate',
      responseType: 'dataurl',
      status: 'error',
    });
    res.status(500).json({ error: 'Failed to generate QR code' });
  }
});

app.get('/generate-image', async (req, res) => {
  const data = req.query.data?.trim() || 'Hello World';

  try {
    const qrCodeBuffer = await QRCode.toBuffer(data, {
      width: 450,
      margin: 2,
    });
    await saveRequest({
      data,
      route: '/generate-image',
      responseType: 'image',
      status: 'success',
    });
    res.setHeader('Content-Type', 'image/png');
    res.send(qrCodeBuffer);
  } catch (err) {
    await saveRequest({
      data,
      route: '/generate-image',
      responseType: 'image',
      status: 'error',
    });
    res.status(500).send('Failed to generate QR code');
  }
});

app.post('/api/requests', async (req, res) => {
  const data = req.body.data?.trim();
  const requestType = req.body.requestType === 'image' ? 'image' : 'dataurl';

  if (!data) {
    return res.status(400).json({ error: 'Request body must include data' });
  }

  try {
    if (requestType === 'image') {
      const qrCodeBuffer = await QRCode.toBuffer(data, {
        width: 450,
        margin: 2,
      });
      await saveRequest({
        data,
        route: '/api/requests',
        responseType: 'image',
        status: 'success',
      });
      res.setHeader('Content-Type', 'image/png');
      return res.send(qrCodeBuffer);
    }

    const qrCodeDataURL = await QRCode.toDataURL(data, {
      width: 450,
      margin: 2,
    });
    const record = await saveRequest({
      data,
      route: '/api/requests',
      responseType: 'dataurl',
      status: 'success',
    });
    res.json({ request: record, qrCode: qrCodeDataURL });
  } catch (err) {
    await saveRequest({
      data,
      route: '/api/requests',
      responseType: requestType,
      status: 'error',
    });
    res.status(500).json({ error: 'Failed to create request' });
  }
});

app.get('/api/requests', async (req, res) => {
  try {
    const requests = await qrCollection
      .find({})
      .sort({ createdAt: -1 })
      .limit(100)
      .toArray();
    res.json(requests);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch requests' });
  }
});

app.get('/api/requests/:id', async (req, res) => {
  const id = req.params.id;

  if (!ObjectId.isValid(id)) {
    return res.status(400).json({ error: 'Invalid request id' });
  }

  try {
    const request = await qrCollection.findOne({ _id: new ObjectId(id) });
    if (!request) {
      return res.status(404).json({ error: 'Request not found' });
    }
    res.json(request);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch request' });
  }
});

app.put('/api/requests/:id', async (req, res) => {
  const id = req.params.id;
  const data = req.body.data?.trim();

  if (!ObjectId.isValid(id)) {
    return res.status(400).json({ error: 'Invalid request id' });
  }

  if (!data) {
    return res.status(400).json({ error: 'Request body must include data' });
  }

  try {
    const update = {
      $set: {
        data,
        updatedAt: new Date(),
      },
    };
    const result = await qrCollection.updateOne({ _id: new ObjectId(id) }, update);
    if (result.matchedCount === 0) {
      return res.status(404).json({ error: 'Request not found' });
    }
    const updatedRequest = await qrCollection.findOne({ _id: new ObjectId(id) });
    res.json(updatedRequest);
  } catch (err) {
    res.status(500).json({ error: 'Failed to update request' });
  }
});

app.delete('/api/requests/:id', async (req, res) => {
  const id = req.params.id;

  if (!ObjectId.isValid(id)) {
    return res.status(400).json({ error: 'Invalid request id' });
  }

  try {
    const result = await qrCollection.deleteOne({ _id: new ObjectId(id) });
    if (result.deletedCount === 0) {
      return res.status(404).json({ error: 'Request not found' });
    }
    res.json({ deleted: true });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete request' });
  }
});

// Authentication Middleware
const verifyToken = (req, res, next) => {
  const token = req.headers['authorization']?.split(' ')[1];
  
  if (!token) {
    return res.status(401).json({ error: 'No token provided' });
  }
  
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    next();
  } catch (err) {
    res.status(401).json({ error: 'Invalid token' });
  }
};

// Sign Up Endpoint
app.post('/api/signup', async (req, res) => {
  const { fullname, email, username, password } = req.body;

  if (!fullname || !email || !username || !password) {
    return res.status(400).json({ error: 'All fields are required' });
  }

  try {
    // Check if user already exists
    const existingUser = await usersCollection.findOne({
      $or: [{ username }, { email }]
    });

    if (existingUser) {
      return res.status(400).json({ error: 'Username or email already exists' });
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10);

    // Create new user
    const newUser = {
      fullname,
      email,
      username,
      password: hashedPassword,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const result = await usersCollection.insertOne(newUser);
    
    res.json({ 
      message: 'User created successfully',
      userId: result.insertedId 
    });
  } catch (err) {
    console.error('Signup error:', err);
    res.status(500).json({ error: 'Failed to create user' });
  }
});

// Login Endpoint
app.post('/api/login', async (req, res) => {
  const { username, password } = req.body;

  if (!username || !password) {
    return res.status(400).json({ error: 'Username and password are required' });
  }

  try {
    // Find user by username or email
    const user = await usersCollection.findOne({
      $or: [{ username }, { email: username }]
    });

    if (!user) {
      return res.status(401).json({ error: 'Invalid username or password' });
    }

    // Verify password
    const passwordMatch = await bcrypt.compare(password, user.password);

    if (!passwordMatch) {
      return res.status(401).json({ error: 'Invalid username or password' });
    }

    // Generate JWT token
    const token = jwt.sign(
      { userId: user._id, username: user.username, email: user.email },
      JWT_SECRET,
      { expiresIn: '24h' }
    );

    res.json({ 
      message: 'Login successful',
      token,
      user: { id: user._id, username: user.username, email: user.email }
    });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Failed to login' });
  }
});

// Protected endpoint example - Get user profile
app.get('/api/profile', verifyToken, async (req, res) => {
  try {
    const user = await usersCollection.findOne({ _id: new ObjectId(req.user.userId) });
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }
    res.json({
      id: user._id,
      username: user.username,
      email: user.email,
      fullname: user.fullname
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch profile' });
  }
});

app.use((req, res) => {
  res.status(404).json({ error: 'Endpoint not found' });
});

app.listen(PORT, () => {
  console.log(`QR Code Generator Service running on http://localhost:${PORT}`);
});
