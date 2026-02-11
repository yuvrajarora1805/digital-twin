# Digital Twin - Car Sensor Monitoring System

A real-time car sensor monitoring system with WebSocket-based data streaming, featuring a modern web dashboard and control panel.

## 🚗 Project Overview

This project simulates and visualizes car sensor data in real-time, including GPS, wheel RPM, battery status, ultrasonic sensors, and more. It consists of three main components:

- **Backend**: Node.js WebSocket server that simulates realistic car sensor data
- **Frontend**: Real-time dashboard displaying sensor data with interactive visualizations
- **Control Panel**: Administrative interface for monitoring and controlling the system

## 📁 Project Structure

```
digital_twin/
├── backend/          # Node.js WebSocket server
├── frontend/         # Real-time sensor dashboard
├── control-panel/    # Admin control interface
└── test.py          # Testing utilities
```

## 🚀 Quick Start

### Backend Server

```bash
cd backend
npm install
npm start
```

The server will start on `http://localhost:3000`

### Frontend Dashboard

Open `frontend/index.html` in a web browser or serve it with a local server:

```bash
cd frontend
# Using Python
python -m http.server 8080
# Or using Node.js
npx http-server -p 8080
```

### Control Panel

Open `control-panel/index.html` in a web browser.

## ✨ Features

### Backend
- ✅ Real-time WebSocket data streaming
- ✅ REST API endpoints
- ✅ Realistic sensor simulation (speed, GPS, battery, ultrasonic sensors)
- ✅ Configurable update intervals

### Frontend
- ✅ Live sensor data visualization
- ✅ Interactive charts and gauges
- ✅ GPS tracking
- ✅ Battery monitoring
- ✅ Ultrasonic sensor displays

### Control Panel
- ✅ System monitoring
- ✅ Configuration management
- ✅ Real-time status updates

## 📡 API Endpoints

### REST API
- `GET /api/sensor-data/latest` - Get latest sensor data

### WebSocket
- Event: `sensor-data` - Emitted every 500ms with updated sensor data

## 🛠️ Technologies Used

- **Backend**: Node.js, Socket.IO, Express
- **Frontend**: HTML5, CSS3, JavaScript, Socket.IO Client
- **Data Visualization**: Real-time charts and gauges

## 📊 Sensor Data

The system monitors:
- GPS location (latitude, longitude, altitude, speed)
- Wheel RPM (all four wheels)
- Vehicle speed
- Battery status (voltage, current, SOC, SOH)
- Ultrasonic sensors (front, rear, sides)
- Steering angle
- Turn signals
- Brake status
- Seat sensors

## 📝 License

This project is open source and available for educational purposes.

## 👨‍💻 Author

Yuvraj Arora
