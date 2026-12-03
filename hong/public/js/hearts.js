// Lovely Floating Hearts & Blossom Petals Particle Engine
class HeartParticleManager {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.id = 'hearts-canvas';
    this.canvas.style.position = 'fixed';
    this.canvas.style.inset = '0';
    this.canvas.style.width = '100vw';
    this.canvas.style.height = '100vh';
    this.canvas.style.pointerEvents = 'none';
    this.canvas.style.zIndex = '99999';
    document.body.appendChild(this.canvas);

    this.ctx = this.canvas.getContext('2d');
    this.particles = [];
    this.animating = false;

    this.colors = ['#FF6B93', '#FF8FAB', '#FFB3C6', '#F24C7C', '#FFB3A7', '#E5B8F4', '#FFD166'];
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  resize() {
    this.canvas.width = window.innerWidth;
    this.canvas.height = window.innerHeight;
  }

  burst(originX = window.innerWidth / 2, originY = window.innerHeight / 2, count = 36) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = Math.random() * 8 + 3;
      const r = Math.random();
      const shape = r < 0.2 ? 'tennis' : (r < 0.78 ? 'heart' : 'petal');
      this.particles.push({
        x: originX,
        y: originY,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 4.5,
        size: Math.random() * 10 + 8,
        color: shape === 'tennis' ? '#C9EC63' : this.colors[Math.floor(Math.random() * this.colors.length)],
        rotation: (Math.random() - 0.5) * 40,
        rotationSpeed: (Math.random() - 0.5) * 6,
        opacity: 1,
        decay: Math.random() * 0.015 + 0.012,
        gravity: 0.16,
        shape
      });
    }

    if (!this.animating) {
      this.animating = true;
      this.animate();
    }
  }

  drawHeart(ctx, size) {
    const s = size * 0.55;
    ctx.beginPath();
    ctx.moveTo(0, s * 0.35);
    ctx.bezierCurveTo(-s, -s * 0.55, -s * 1.4, s * 0.65, 0, s * 1.45);
    ctx.bezierCurveTo(s * 1.4, s * 0.65, s, -s * 0.55, 0, s * 0.35);
    ctx.closePath();
    ctx.fill();
  }

  drawPetal(ctx, size) {
    ctx.beginPath();
    ctx.ellipse(0, 0, size * 0.55, size * 0.32, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  drawTennisBall(ctx, size) {
    const rad = size * 0.48;
    ctx.beginPath();
    ctx.arc(0, 0, rad, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = Math.max(1.2, rad * 0.18);
    ctx.beginPath();
    ctx.arc(-rad * 0.85, 0, rad * 0.72, -0.85, 0.85);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(rad * 0.85, 0, rad * 0.72, Math.PI - 0.85, Math.PI + 0.85);
    ctx.stroke();
  }

  animate() {
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vy += p.gravity;
      p.vx *= 0.985;
      p.rotation += p.rotationSpeed;
      p.opacity -= p.decay;

      if (p.opacity <= 0) {
        this.particles.splice(i, 1);
        continue;
      }

      this.ctx.save();
      this.ctx.translate(p.x, p.y);
      this.ctx.rotate((p.rotation * Math.PI) / 180);
      this.ctx.globalAlpha = Math.max(0, p.opacity);
      this.ctx.fillStyle = p.color;

      if (p.shape === 'heart') {
        this.drawHeart(this.ctx, p.size);
      } else if (p.shape === 'tennis') {
        this.drawTennisBall(this.ctx, p.size);
      } else {
        this.drawPetal(this.ctx, p.size);
      }

      this.ctx.restore();
    }

    if (this.particles.length > 0) {
      requestAnimationFrame(() => this.animate());
    } else {
      this.animating = false;
      this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    }
  }
}

window.hearts = new HeartParticleManager();
