/**
 * Audio Alert & Incident Log Controller
 */

class AlertSystem {
  constructor() {
    this.audioCtx = null;
    this.isMuted = false;
    this.lastAlarmTime = 0;
    this.alarmInterval = 2500; // ms between sound triggers
    this.incidentLogs = [];
    this.snapshots = [];
  }

  initAudio() {
    if (!this.audioCtx) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      this.audioCtx = new AudioContext();
    }
    if (this.audioCtx.state === 'suspended') {
      this.audioCtx.resume();
    }
  }

  setMuted(muted) {
    this.isMuted = muted;
  }

  // Synthesize warning siren using Web Audio API
  triggerAlarmSound() {
    if (this.isMuted) return;
    this.initAudio();
    if (!this.audioCtx) return;

    const now = Date.now();
    if (now - this.lastAlarmTime < this.alarmInterval) return;
    this.lastAlarmTime = now;

    try {
      const osc1 = this.audioCtx.createOscillator();
      const osc2 = this.audioCtx.createOscillator();
      const gainNode = this.audioCtx.createGain();

      osc1.type = 'sawtooth';
      osc2.type = 'sine';

      // Siren frequency sweep from 600Hz to 950Hz
      const currentTime = this.audioCtx.currentTime;
      osc1.frequency.setValueAtTime(650, currentTime);
      osc1.frequency.exponentialRampToValueAtTime(950, currentTime + 0.2);
      osc1.frequency.exponentialRampToValueAtTime(650, currentTime + 0.4);

      osc2.frequency.setValueAtTime(325, currentTime);
      osc2.frequency.exponentialRampToValueAtTime(475, currentTime + 0.2);

      gainNode.gain.setValueAtTime(0.15, currentTime);
      gainNode.gain.exponentialRampToValueAtTime(0.01, currentTime + 0.45);

      osc1.connect(gainNode);
      osc2.connect(gainNode);
      gainNode.connect(this.audioCtx.destination);

      osc1.start(currentTime);
      osc2.start(currentTime);
      osc1.stop(currentTime + 0.45);
      osc2.stop(currentTime + 0.45);
    } catch (e) {
      console.warn("Audio playback error:", e);
    }
  }

  logIncident(personCount, threshold) {
    const timestamp = new Date();
    const timeStr = timestamp.toLocaleTimeString();
    const isAlert = personCount > threshold;

    const logEntry = {
      id: Date.now(),
      time: timeStr,
      timestamp: timestamp,
      count: personCount,
      threshold: threshold,
      isAlert: isAlert,
      message: isAlert 
        ? `HIGH CROWD WARNING (${personCount} People Detected > ${threshold})`
        : `Normal Traffic (${personCount} People Detected)`
    };

    // Avoid duplicated consecutive identical logs within 3 sec
    if (this.incidentLogs.length > 0) {
      const last = this.incidentLogs[0];
      if (last.isAlert === isAlert && last.count === personCount && (timestamp - last.timestamp < 3000)) {
        return logEntry;
      }
    }

    this.incidentLogs.unshift(logEntry);
    if (this.incidentLogs.length > 50) this.incidentLogs.pop();
    
    return logEntry;
  }

  exportCSV() {
    if (this.incidentLogs.length === 0) {
      alert("No incident log data available to export.");
      return;
    }

    let csvContent = "data:text/csv;charset=utf-8,ID,Timestamp,Headcount,Threshold,Status,Message\n";
    this.incidentLogs.forEach(row => {
      const status = row.isAlert ? "CRITICAL BREACH" : "NORMAL";
      csvContent += `${row.id},${row.time},${row.count},${row.threshold},${status},"${row.message}"\n`;
    });

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `crowd_monitoring_report_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }
}

export const alertSystem = new AlertSystem();
