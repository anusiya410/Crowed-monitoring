import { createIcons, icons } from 'lucide';
import { aiEngine } from './aiEngine.js';
import { analyticsManager } from './analytics.js';
import { alertSystem } from './alerts.js';

class App {
  constructor() {
    // Core parameters
    this.threshold = 7; // STRICT DIRECTIVE REQUIREMENT: > 7 people alert
    this.currentCount = 0;
    this.peakCount = 0;
    this.totalAlertsCount = 0;
    this.currentSource = 'demo'; // 'webcam', 'upload', 'demo'
    
    // FPS & Latency performance monitoring
    this.fps = 0;
    this.lastFrameTime = performance.now();
    this.frameCount = 0;
    this.fpsInterval = 1000;
    this.lastFpsUpdate = performance.now();
    this.inferenceTime = 0;
    
    // UI Elements
    this.canvas = document.getElementById('display-canvas');
    this.webcamVideo = document.getElementById('webcam-video');
    this.uploadedVideo = document.getElementById('uploaded-video');
    this.loadingOverlay = document.getElementById('loading-overlay');
    this.loadingText = document.getElementById('loading-text');

    this.isDetecting = false;
    this.simulatedTargetCount = 9; // Default demo feed starts at 9 people to demonstrate alert state immediately
  }

  async init() {
    createIcons({ icons });

    // Initialize Chart telemetry
    analyticsManager.initChart('analytics-chart', this.threshold);

    // Bind event listeners
    this.bindEvents();

    // Load AI engine model
    const loaded = await aiEngine.loadModel((msg) => {
      if (this.loadingText) this.loadingText.textContent = msg;
    });

    if (this.loadingOverlay) {
      this.loadingOverlay.style.opacity = '0';
      setTimeout(() => this.loadingOverlay.style.display = 'none', 500);
    }

    // Start detection processing loop
    this.isDetecting = true;
    this.startDetectionLoop();

    // Initial log entry
    this.addLogItem(`System initialized. Monitoring limit set to > ${this.threshold} Persons.`, false);
  }

  bindEvents() {
    // Threshold Slider Control
    const thresholdSlider = document.getElementById('threshold-slider');
    const thresholdValDisplay = document.getElementById('threshold-val-display');
    const badgeThreshold = document.getElementById('badge-threshold');

    if (thresholdSlider) {
      thresholdSlider.addEventListener('input', (e) => {
        this.threshold = parseInt(e.target.value, 10);
        if (thresholdValDisplay) thresholdValDisplay.textContent = this.threshold;
        if (badgeThreshold) badgeThreshold.textContent = this.threshold;
        analyticsManager.setThreshold(this.threshold);
      });
    }

    // Source Selector Buttons
    document.querySelectorAll('.btn-source').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const source = e.currentTarget.dataset.source;
        this.switchSource(source);
      });
    });

    // File Upload Handler
    const fileInput = document.getElementById('file-input');
    if (fileInput) {
      fileInput.addEventListener('change', (e) => this.handleFileUpload(e));
    }

    // Controls & Toggles
    const toggleBoxes = document.getElementById('toggle-boxes');
    if (toggleBoxes) {
      toggleBoxes.addEventListener('change', (e) => {
        aiEngine.showBoundingBoxes = e.target.checked;
      });
    }

    const toggleHeatmap = document.getElementById('toggle-heatmap');
    if (toggleHeatmap) {
      toggleHeatmap.addEventListener('change', (e) => {
        aiEngine.showHeatmap = e.target.checked;
      });
    }

    const toggleCentroids = document.getElementById('toggle-centroids');
    if (toggleCentroids) {
      toggleCentroids.addEventListener('change', (e) => {
        aiEngine.showCentroids = e.target.checked;
      });
    }

    const toggleRoi = document.getElementById('toggle-roi');
    if (toggleRoi) {
      toggleRoi.addEventListener('change', (e) => {
        aiEngine.roiEnabled = e.target.checked;
      });
    }

    const toggleMute = document.getElementById('toggle-mute');
    if (toggleMute) {
      toggleMute.addEventListener('change', (e) => {
        alertSystem.setMuted(e.target.checked);
      });
    }

    // Demo Crowd Count Quick Slider (For instant crowd adjustment during demo)
    const demoSlider = document.getElementById('demo-crowd-slider');
    const demoCrowdVal = document.getElementById('demo-crowd-val');
    if (demoSlider) {
      demoSlider.addEventListener('input', (e) => {
        this.simulatedTargetCount = parseInt(e.target.value, 10);
        if (demoCrowdVal) demoCrowdVal.textContent = this.simulatedTargetCount;
      });
    }

    // Export CSV Button
    const btnExport = document.getElementById('btn-export-csv');
    if (btnExport) {
      btnExport.addEventListener('click', () => alertSystem.exportCSV());
    }
  }

  async switchSource(source) {
    this.currentSource = source;
    document.querySelectorAll('.btn-source').forEach(b => b.classList.remove('active'));
    
    const activeBtn = document.querySelector(`.btn-source[data-source="${source}"]`);
    if (activeBtn) activeBtn.classList.add('active');

    const demoControls = document.getElementById('demo-controls-panel');

    if (source === 'webcam') {
      if (demoControls) demoControls.style.display = 'none';
      await this.startWebcam();
    } else if (source === 'upload') {
      if (demoControls) demoControls.style.display = 'none';
      this.stopWebcam();
      document.getElementById('file-input').click();
    } else if (source === 'demo') {
      if (demoControls) demoControls.style.display = 'flex';
      this.stopWebcam();
      this.addLogItem("Switched to Synthetic Crowd Feed Generator.", false);
    }
  }

  async startWebcam() {
    this.stopWebcam();
    this.webcamError = null;

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      const msg = "Webcam API (getUserMedia) is not supported in this browser or protocol.";
      this.webcamError = msg;
      this.addLogItem(`Camera Error: ${msg}`, true);
      alert(msg);
      return;
    }

    // Constraint ladder for maximum webcam compatibility
    const constraintLadder = [
      { video: { width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false },
      { video: { width: { ideal: 640 }, height: { ideal: 480 } }, audio: false },
      { video: true, audio: false }
    ];

    let stream = null;
    let lastErr = null;

    for (const constraints of constraintLadder) {
      try {
        stream = await navigator.mediaDevices.getUserMedia(constraints);
        if (stream) break;
      } catch (err) {
        lastErr = err;
      }
    }

    if (stream) {
      this.webcamVideo.srcObject = stream;
      try {
        await this.webcamVideo.play();
        this.addLogItem("Live Camera Feed Connected Successfully.", false);
        this.webcamError = null;
      } catch (playErr) {
        console.error("Video play error:", playErr);
      }
    } else {
      let friendlyError = "Could not access camera.";
      if (lastErr) {
        if (lastErr.name === 'NotAllowedError' || lastErr.name === 'PermissionDeniedError') {
          friendlyError = "Camera access denied. Please allow camera permissions in your browser address bar.";
        } else if (lastErr.name === 'NotFoundError' || lastErr.name === 'DevicesNotFoundError') {
          friendlyError = "No camera device found on this system.";
        } else if (lastErr.name === 'NotReadableError' || lastErr.name === 'TrackStartError') {
          friendlyError = "Camera is currently being used by another application (Zoom, Teams, etc.).";
        } else {
          friendlyError = `Camera Error: ${lastErr.message || lastErr.name}`;
        }
      }
      this.webcamError = friendlyError;
      this.addLogItem(`Camera Failed: ${friendlyError}`, true);
      alert(`${friendlyError}\n\nTips:\n- Make sure your webcam is plugged in.\n- Check if another app (Zoom/Teams/Browser tab) is using the camera.\n- Ensure browser camera permissions are set to 'Allow'.`);
    }
  }

  stopWebcam() {
    if (this.webcamVideo && this.webcamVideo.srcObject) {
      const tracks = this.webcamVideo.srcObject.getTracks();
      tracks.forEach(track => track.stop());
      this.webcamVideo.srcObject = null;
    }
    this.webcamError = null;
  }

  handleFileUpload(event) {
    const file = event.target.files[0];
    if (!file) return;

    const url = URL.createObjectURL(file);
    if (file.type.startsWith('video/')) {
      this.uploadedVideo.src = url;
      this.uploadedVideo.play();
      this.addLogItem(`Loaded Uploaded Video: ${file.name}`, false);
    } else if (file.type.startsWith('image/')) {
      const img = new Image();
      img.onload = () => {
        this.uploadedImage = img;
        this.addLogItem(`Loaded Uploaded Image: ${file.name}`, false);
      };
      img.src = url;
    }
  }

  async startDetectionLoop() {
    const loop = async () => {
      if (!this.isDetecting) return;

      const startTime = performance.now();
      let detections = [];
      let currentVideoElement = null;

      if (this.currentSource === 'webcam') {
        currentVideoElement = this.webcamVideo;
        if (this.webcamVideo.readyState >= 2) {
          detections = await aiEngine.detect(this.webcamVideo);
        }
      } else if (this.currentSource === 'upload') {
        if (this.uploadedVideo && this.uploadedVideo.readyState >= 2) {
          currentVideoElement = this.uploadedVideo;
          detections = await aiEngine.detect(this.uploadedVideo);
        } else if (this.uploadedImage) {
          detections = await aiEngine.detect(this.uploadedImage);
        }
      } else if (this.currentSource === 'demo') {
        detections = aiEngine.getSimulatedDetections(this.simulatedTargetCount, this.canvas.width, this.canvas.height);
      }

      this.inferenceTime = Math.round(performance.now() - startTime);
      this.currentCount = detections.length;

      // Update Peak Count
      if (this.currentCount > this.peakCount) {
        this.peakCount = this.currentCount;
        const peakEl = document.getElementById('stat-peak-count');
        if (peakEl) peakEl.textContent = this.peakCount;
      }

      // Check Crowd Alert Threshold (> 7 people threshold breach)
      const isBreached = this.currentCount > this.threshold;

      if (isBreached) {
        alertSystem.triggerAlarmSound();
        const log = alertSystem.logIncident(this.currentCount, this.threshold);
        if (log && log.isAlert) {
          this.totalAlertsCount++;
          const alertStatEl = document.getElementById('stat-total-alerts');
          if (alertStatEl) alertStatEl.textContent = this.totalAlertsCount;
          this.addLogItem(log.message, true);
        }
      }

      // Render overlay on Canvas
      aiEngine.renderDetections(this.canvas, currentVideoElement, detections, {
        isAlert: isBreached,
        webcamError: this.webcamError
      });

      // Update UI Telemetry & HUD Display
      this.updateUI(isBreached);

      // FPS Calc
      this.frameCount++;
      const now = performance.now();
      if (now - this.lastFpsUpdate >= this.fpsInterval) {
        this.fps = Math.round((this.frameCount * 1000) / (now - this.lastFpsUpdate));
        this.frameCount = 0;
        this.lastFpsUpdate = now;
        const fpsEl = document.getElementById('hud-fps-val');
        if (fpsEl) fpsEl.textContent = `${this.fps} FPS | ${this.inferenceTime}ms`;
      }

      requestAnimationFrame(loop);
    };

    requestAnimationFrame(loop);
  }

  updateUI(isBreached) {
    // Update Counter HUD
    const hudCountVal = document.getElementById('hud-count-val');
    const hudStatusTag = document.getElementById('hud-status-tag');
    const alertBanner = document.getElementById('alert-banner-overlay');
    const videoCard = document.getElementById('video-card-container');

    if (hudCountVal) {
      hudCountVal.textContent = this.currentCount;
      if (isBreached) {
        hudCountVal.classList.add('alert');
      } else {
        hudCountVal.classList.remove('alert');
      }
    }

    if (hudStatusTag) {
      if (isBreached) {
        hudStatusTag.textContent = `CRITICAL: > ${this.threshold} CROWD BREACH`;
        hudStatusTag.className = 'hud-status-tag status-alert';
      } else {
        hudStatusTag.textContent = 'SECURE / CLEAR';
        hudStatusTag.className = 'hud-status-tag status-safe';
      }
    }

    if (alertBanner) {
      if (isBreached) {
        alertBanner.classList.add('show');
        const alertMsg = document.getElementById('alert-banner-msg');
        if (alertMsg) alertMsg.textContent = `High crowd density detected (${this.currentCount} People Exceed Limit of ${this.threshold})`;
      } else {
        alertBanner.classList.remove('show');
      }
    }

    if (videoCard) {
      if (isBreached) {
        videoCard.classList.add('alert-state');
      } else {
        videoCard.classList.remove('alert-state');
      }
    }

    // Telemetry Stat Cards
    const currentCountStat = document.getElementById('stat-current-count');
    if (currentCountStat) {
      currentCountStat.textContent = this.currentCount;
      currentCountStat.className = isBreached ? 'stat-val alert' : 'stat-val primary';
    }

    const latencyStat = document.getElementById('stat-latency');
    if (latencyStat) latencyStat.textContent = `${this.inferenceTime} ms`;

    // Analytics Chart update
    analyticsManager.updateData(this.currentCount, this.threshold);
  }

  addLogItem(message, isAlert = false) {
    const container = document.getElementById('logs-list-container');
    if (!container) return;

    const timeStr = new Date().toLocaleTimeString();
    const item = document.createElement('div');
    item.className = `log-item ${isAlert ? 'alert-log' : ''}`;
    item.innerHTML = `
      <div class="log-info">
        <span class="log-time">[${timeStr}]</span>
        <span class="log-desc">${message}</span>
      </div>
      <span class="log-count">${this.currentCount} PPL</span>
    `;

    container.insertBefore(item, container.firstChild);
    if (container.children.length > 40) {
      container.removeChild(container.lastChild);
    }
  }
}

document.addEventListener('DOMContentLoaded', () => {
  const app = new App();
  app.init();
});
