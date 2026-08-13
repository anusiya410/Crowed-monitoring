import * as tf from '@tensorflow/tfjs-core';
import '@tensorflow/tfjs-backend-webgl';
import '@tensorflow/tfjs-backend-cpu';
import * as cocoSsd from '@tensorflow-models/coco-ssd';

class AIEngine {
  constructor() {
    this.model = null;
    this.isLoaded = false;
    this.minConfidence = 0.45;
    this.showBoundingBoxes = true;
    this.showHeatmap = true;
    this.showCentroids = true;
    this.roiEnabled = false;
    
    // Synthetic Crowd Simulation Generator state
    this.simulatedPersons = [];
    this.initSimulation();
  }

  async loadModel(onProgress) {
    try {
      if (onProgress) onProgress("Initializing TensorFlow WebGL Backend...");
      await tf.setBackend('webgl').catch(() => tf.setBackend('cpu'));
      await tf.ready();
      
      if (onProgress) onProgress("Downloading COCO-SSD Object Detection Model...");
      this.model = await cocoSsd.load({ base: 'lite_mobilenet_v2' });
      this.isLoaded = true;
      if (onProgress) onProgress("AI Model Ready!");
      return true;
    } catch (err) {
      console.error("Failed to load TensorFlow Model:", err);
      if (onProgress) onProgress("Error loading AI model. Falling back to synthetic simulation mode.");
      return false;
    }
  }

  async detect(imageSource) {
    if (!this.model || !this.isLoaded) return [];
    try {
      const predictions = await this.model.detect(imageSource, 20, this.minConfidence);
      // Filter strictly for 'person' category
      return predictions.filter(p => p.class === 'person');
    } catch (e) {
      return [];
    }
  }

  // Draw overlay with boxes, labels, centroids, and heatmap onto display canvas
  renderDetections(canvas, videoElement, persons, options = {}) {
    const ctx = canvas.getContext('2d');
    const width = canvas.width;
    const height = canvas.height;

    ctx.clearRect(0, 0, width, height);

    // 1. Render base video frame
    if (videoElement && videoElement.readyState >= 2) {
      ctx.drawImage(videoElement, 0, 0, width, height);
    } else {
      // Dark background grid if video not available
      ctx.fillStyle = '#0a0d14';
      ctx.fillRect(0, 0, width, height);

      // Grid lines
      ctx.strokeStyle = 'rgba(0, 240, 255, 0.05)';
      ctx.lineWidth = 1;
      for (let x = 0; x < width; x += 40) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, height); ctx.stroke();
      }
      for (let y = 0; y < height; y += 40) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(width, y); ctx.stroke();
      }

      if (options.webcamError) {
        ctx.fillStyle = 'rgba(255, 0, 85, 0.1)';
        ctx.fillRect(width * 0.15, height * 0.25, width * 0.7, height * 0.5);
        ctx.strokeStyle = '#ff0055';
        ctx.lineWidth = 2;
        ctx.strokeRect(width * 0.15, height * 0.25, width * 0.7, height * 0.5);

        ctx.fillStyle = '#ff0055';
        ctx.font = 'bold 22px "Inter", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('📷 CAMERA FEED UNAVAILABLE', width / 2, height * 0.38);

        ctx.fillStyle = '#f0f4f8';
        ctx.font = '15px "Inter", sans-serif';
        ctx.fillText(options.webcamError, width / 2, height * 0.47);

        ctx.fillStyle = '#8a9bb0';
        ctx.font = '13px "JetBrains Mono", monospace';
        ctx.fillText('Check browser address bar camera permissions or close other apps using camera.', width / 2, height * 0.56);
        ctx.textAlign = 'left';
      }
    }

    // 2. Heatmap Density Layer
    if (this.showHeatmap && persons.length > 0) {
      this.renderHeatmap(ctx, persons, width, height);
    }

    // 3. Region of Interest (ROI) Masking Box
    if (this.roiEnabled) {
      const roiMarginX = width * 0.15;
      const roiMarginY = height * 0.15;
      ctx.strokeStyle = 'rgba(255, 153, 0, 0.8)';
      ctx.setLineDash([8, 4]);
      ctx.lineWidth = 2;
      ctx.strokeRect(roiMarginX, roiMarginY, width - roiMarginX * 2, height - roiMarginY * 2);
      ctx.setLineDash([]);
      
      ctx.fillStyle = 'rgba(255, 153, 0, 0.9)';
      ctx.font = '11px "JetBrains Mono"';
      ctx.fillText('ROI MONITORING ZONE', roiMarginX + 8, roiMarginY - 6);
    }

    const isThresholdBreached = options.isAlert;

    // 4. Render Individual Detections (Boxes & Centroids)
    persons.forEach((person, index) => {
      const [x, y, w, h] = person.bbox;
      const centerX = x + w / 2;
      const centerY = y + h / 2;

      // Color scheme based on threshold breach state
      const boxColor = isThresholdBreached ? '#ff0055' : '#00f0ff';
      const boxGlow = isThresholdBreached ? 'rgba(255,0,85,0.6)' : 'rgba(0,240,255,0.5)';

      if (this.showBoundingBoxes) {
        // High-Tech Corner Bounding Box Design
        ctx.strokeStyle = boxColor;
        ctx.lineWidth = 2;
        ctx.shadowColor = boxGlow;
        ctx.shadowBlur = 10;

        // Main Box
        ctx.fillStyle = isThresholdBreached ? 'rgba(255, 0, 85, 0.12)' : 'rgba(0, 240, 255, 0.08)';
        ctx.fillRect(x, y, w, h);
        ctx.strokeRect(x, y, w, h);
        ctx.shadowBlur = 0; // reset blur

        // Top Header Label Tag
        const confidence = Math.round(person.score * 100);
        const labelText = `ID #${index + 1} | ${confidence}%`;
        
        ctx.fillStyle = boxColor;
        const textWidth = ctx.measureText(labelText).width + 12;
        ctx.fillRect(x, y - 20 < 0 ? y : y - 20, textWidth, 20);

        ctx.fillStyle = '#000000';
        ctx.font = 'bold 11px "JetBrains Mono"';
        ctx.fillText(labelText, x + 6, (y - 20 < 0 ? y + 14 : y - 6));
      }

      // Centroid Tracking Node
      if (this.showCentroids) {
        ctx.beginPath();
        ctx.arc(centerX, centerY, 4, 0, 2 * Math.PI);
        ctx.fillStyle = '#00ffaa';
        ctx.fill();

        ctx.beginPath();
        ctx.arc(centerX, centerY, 8, 0, 2 * Math.PI);
        ctx.strokeStyle = 'rgba(0, 255, 170, 0.6)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    });
  }

  // Draw smooth thermal-style spatial density heatmap
  renderHeatmap(ctx, persons, width, height) {
    const offscreen = document.createElement('canvas');
    offscreen.width = width;
    offscreen.height = height;
    const offCtx = offscreen.getContext('2d');

    persons.forEach(p => {
      const [x, y, w, h] = p.bbox;
      const cx = x + w / 2;
      const cy = y + h / 2;
      const radius = Math.max(w, h) * 1.2;

      const grad = offCtx.createRadialGradient(cx, cy, 5, cx, cy, radius);
      grad.addColorStop(0, 'rgba(255, 0, 85, 0.45)');
      grad.addColorStop(0.5, 'rgba(255, 153, 0, 0.25)');
      grad.addColorStop(1, 'rgba(0, 240, 255, 0)');

      offCtx.fillStyle = grad;
      offCtx.beginPath();
      offCtx.arc(cx, cy, radius, 0, Math.PI * 2);
      offCtx.fill();
    });

    ctx.globalAlpha = 0.65;
    ctx.drawImage(offscreen, 0, 0);
    ctx.globalAlpha = 1.0;
  }

  // Synthetic Crowd Generator for Demo Feed (Generates moving simulated crowd 0-12 people)
  initSimulation() {
    this.simulatedPersons = [];
    // Start with 9 people to immediately trigger the >7 threshold for demo
    for (let i = 0; i < 9; i++) {
      this.simulatedPersons.push(this.createRandomSimulatedPerson(i));
    }
  }

  createRandomSimulatedPerson(id) {
    return {
      bbox: [
        100 + Math.random() * 800,
        100 + Math.random() * 400,
        70 + Math.random() * 30,
        140 + Math.random() * 50
      ],
      vx: (Math.random() - 0.5) * 3,
      vy: (Math.random() - 0.5) * 2,
      score: 0.88 + Math.random() * 0.1,
      class: 'person'
    };
  }

  getSimulatedDetections(targetCount = null, canvasWidth = 1280, canvasHeight = 720) {
    if (targetCount !== null) {
      while (this.simulatedPersons.length < targetCount) {
        this.simulatedPersons.push(this.createRandomSimulatedPerson(this.simulatedPersons.length));
      }
      while (this.simulatedPersons.length > targetCount) {
        this.simulatedPersons.pop();
      }
    }

    // Move simulated persons
    this.simulatedPersons.forEach(p => {
      p.bbox[0] += p.vx;
      p.bbox[1] += p.vy;

      // Bounce boundaries
      if (p.bbox[0] < 50 || p.bbox[0] > canvasWidth - 150) p.vx *= -1;
      if (p.bbox[1] < 50 || p.bbox[1] > canvasHeight - 200) p.vy *= -1;
    });

    return [...this.simulatedPersons];
  }
}

export const aiEngine = new AIEngine();
