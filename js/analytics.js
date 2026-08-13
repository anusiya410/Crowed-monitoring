import { Chart, registerables } from 'chart.js';
Chart.register(...registerables);

class AnalyticsManager {
  constructor() {
    this.chart = null;
    this.maxDataPoints = 30;
    this.labels = Array(30).fill('');
    this.dataPoints = Array(30).fill(0);
    this.threshold = 7;
  }

  initChart(canvasId, initialThreshold = 7) {
    this.threshold = initialThreshold;
    const ctx = document.getElementById(canvasId).getContext('2d');

    const gradient = ctx.createLinearGradient(0, 0, 0, 200);
    gradient.addColorStop(0, 'rgba(0, 240, 255, 0.4)');
    gradient.addColorStop(1, 'rgba(0, 240, 255, 0.0)');

    this.chart = new Chart(ctx, {
      type: 'line',
      data: {
        labels: this.labels,
        datasets: [{
          label: 'Detected Headcount',
          data: this.dataPoints,
          borderColor: '#00f0ff',
          borderWidth: 2,
          pointRadius: 2,
          pointHoverRadius: 5,
          pointBackgroundColor: '#00f0ff',
          backgroundColor: gradient,
          fill: true,
          tension: 0.35
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: {
          duration: 300
        },
        plugins: {
          legend: { display: false },
          tooltip: {
            mode: 'index',
            intersect: false,
            backgroundColor: '#07090e',
            borderColor: '#00f0ff',
            borderWidth: 1,
            titleFont: { family: 'JetBrains Mono' },
            bodyFont: { family: 'JetBrains Mono' }
          }
        },
        scales: {
          x: {
            display: false,
            grid: { display: false }
          },
          y: {
            min: 0,
            suggestedMax: 12,
            grid: {
              color: 'rgba(255, 255, 255, 0.05)'
            },
            ticks: {
              color: '#8a9bb0',
              font: { family: 'JetBrains Mono', size: 10 },
              stepSize: 2
            }
          }
        }
      }
    });
  }

  updateData(count, currentThreshold) {
    if (!this.chart) return;
    this.threshold = currentThreshold;

    const timeStr = new Date().toLocaleTimeString().split(' ')[0];
    
    this.labels.shift();
    this.labels.push(timeStr);

    this.dataPoints.shift();
    this.dataPoints.push(count);

    this.chart.data.labels = this.labels;
    this.chart.data.datasets[0].data = this.dataPoints;

    // Change graph line color dynamically when count exceeds threshold (> 7)
    if (count > this.threshold) {
      this.chart.data.datasets[0].borderColor = '#ff0055';
      this.chart.data.datasets[0].pointBackgroundColor = '#ff0055';
    } else {
      this.chart.data.datasets[0].borderColor = '#00f0ff';
      this.chart.data.datasets[0].pointBackgroundColor = '#00f0ff';
    }

    this.chart.update('none');
  }

  setThreshold(threshold) {
    this.threshold = threshold;
  }
}

export const analyticsManager = new AnalyticsManager();
