import { useState, useRef, useEffect, useCallback } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { authService } from "../services/authService";
import { toast } from "../store/useToastStore";
import { motion, AnimatePresence, useMotionValue, useTransform } from "framer-motion";

/* ═══════════════════════════════════════════════════════════════════
   SVG ICON COMPONENTS — consistent 1.8px stroke, Lucide-style
   ═══════════════════════════════════════════════════════════════════ */

const IconMail = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>
  </svg>
);
const IconLock = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>
  </svg>
);
const IconUser = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>
  </svg>
);
const IconStore = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="m2 7 4.41-4.41A2 2 0 0 1 7.83 2h8.34a2 2 0 0 1 1.42.59L22 7"/><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/>
    <path d="M15 22v-4a2 2 0 0 0-2-2h-2a2 2 0 0 0-2 2v4"/><path d="M2 7h20"/><path d="M22 7v3a2 2 0 0 1-2 2a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 16 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 12 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 8 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 4 12a2 2 0 0 1-2-2V7"/>
  </svg>
);
const IconPhone = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"/>
  </svg>
);
const IconMapPin = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>
  </svg>
);
const IconEye = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>
  </svg>
);
const IconEyeOff = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/>
    <path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/><line x1="2" y1="2" x2="22" y2="22"/>
  </svg>
);
const IconShield = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/>
    <path d="m9 12 2 2 4-4"/>
  </svg>
);
const IconArrowRight = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>
  </svg>
);
const IconSparkles = () => (
  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z"/>
    <path d="M5 3v4"/><path d="M19 17v4"/><path d="M3 5h4"/><path d="M17 19h4"/>
  </svg>
);
const IconChartBar = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/>
  </svg>
);
const IconUsers = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/>
    <path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>
  </svg>
);
const IconUtensilsCrossed = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="m16 2-2.3 2.3a3 3 0 0 0 0 4.2l1.8 1.8a3 3 0 0 0 4.2 0L22 8"/>
    <path d="M15 15 3.3 3.3a4.2 4.2 0 0 0 0 6l7.3 7.3c.7.7 2 .7 2.8 0L15 15Zm0 0 7 7"/>
    <path d="m2.1 21.8 6.4-6.3"/><path d="m19 5-7 7"/>
  </svg>
);
const IconZap = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z"/>
  </svg>
);

/* ═══════════════════════════════════════════════════════════════════
   PARTICLE CANVAS BACKGROUND — animated dots with connecting lines
   ═══════════════════════════════════════════════════════════════════ */
const ParticleBackground = () => {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    let animId;
    let particles = [];

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener("resize", resize);

    // Create particles
    const NUM = 60;
    for (let i = 0; i < NUM; i++) {
      particles.push({
        x: Math.random() * canvas.width,
        y: Math.random() * canvas.height,
        vx: (Math.random() - 0.5) * 0.4,
        vy: (Math.random() - 0.5) * 0.4,
        r: Math.random() * 2 + 0.5,
        o: Math.random() * 0.35 + 0.05,
      });
    }

    const draw = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Draw connecting lines
      for (let i = 0; i < particles.length; i++) {
        for (let j = i + 1; j < particles.length; j++) {
          const dx = particles[i].x - particles[j].x;
          const dy = particles[i].y - particles[j].y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < 150) {
            ctx.beginPath();
            ctx.moveTo(particles[i].x, particles[i].y);
            ctx.lineTo(particles[j].x, particles[j].y);
            ctx.strokeStyle = `rgba(34,197,94,${0.06 * (1 - dist / 150)})`;
            ctx.lineWidth = 0.5;
            ctx.stroke();
          }
        }
      }

      // Draw and update particles
      for (const p of particles) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(34,197,94,${p.o})`;
        ctx.fill();

        p.x += p.vx;
        p.y += p.vy;
        if (p.x < 0 || p.x > canvas.width) p.vx *= -1;
        if (p.y < 0 || p.y > canvas.height) p.vy *= -1;
      }

      animId = requestAnimationFrame(draw);
    };
    draw();

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener("resize", resize);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 0,
        pointerEvents: "none",
      }}
    />
  );
};

/* ═══════════════════════════════════════════════════════════════════
   ANIMATED TYPING TEXT
   ═══════════════════════════════════════════════════════════════════ */
const TypeWriter = ({ words, speed = 90, pause = 2200 }) => {
  const [text, setText] = useState("");
  const [wordIdx, setWordIdx] = useState(0);
  const [charIdx, setCharIdx] = useState(0);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    const current = words[wordIdx];
    let timeout;

    if (!isDeleting && charIdx < current.length) {
      timeout = setTimeout(() => {
        setText(current.slice(0, charIdx + 1));
        setCharIdx(charIdx + 1);
      }, speed);
    } else if (!isDeleting && charIdx === current.length) {
      timeout = setTimeout(() => setIsDeleting(true), pause);
    } else if (isDeleting && charIdx > 0) {
      timeout = setTimeout(() => {
        setText(current.slice(0, charIdx - 1));
        setCharIdx(charIdx - 1);
      }, speed / 2);
    } else if (isDeleting && charIdx === 0) {
      setIsDeleting(false);
      setWordIdx((wordIdx + 1) % words.length);
    }

    return () => clearTimeout(timeout);
  }, [charIdx, isDeleting, wordIdx, words, speed, pause]);

  return (
    <span>
      {text}
      <motion.span
        animate={{ opacity: [1, 0] }}
        transition={{ repeat: Infinity, duration: 0.7, ease: "steps(2)" }}
        style={{ color: "var(--primary)", fontWeight: 400 }}
      >
        |
      </motion.span>
    </span>
  );
};

/* ═══════════════════════════════════════════════════════════════════
   FEATURE CARD DATA
   ═══════════════════════════════════════════════════════════════════ */
const features = [
  {
    icon: <IconChartBar />,
    title: "Analíticas en tiempo real",
    desc: "Métricas de ventas, ingresos y rendimiento al instante.",
    gradient: "linear-gradient(135deg, rgba(34,197,94,0.15), rgba(16,185,129,0.05))",
  },
  {
    icon: <IconUtensilsCrossed />,
    title: "Gestión inteligente de menú",
    desc: "Productos, recetas e inventario perfectamente sincronizados.",
    gradient: "linear-gradient(135deg, rgba(59,130,246,0.15), rgba(99,102,241,0.05))",
  },
  {
    icon: <IconUsers />,
    title: "Equipo y clientes",
    desc: "Administra personal y fideliza a tus clientes.",
    gradient: "linear-gradient(135deg, rgba(168,85,247,0.15), rgba(139,92,246,0.05))",
  },
  {
    icon: <IconZap />,
    title: "Operación instantánea",
    desc: "Punto de venta, cocina y caja conectados en tiempo real.",
    gradient: "linear-gradient(135deg, rgba(245,158,11,0.15), rgba(234,179,8,0.05))",
  },
];

/* ═══════════════════════════════════════════════════════════════════
   INPUT FIELD COMPONENT — with icon, label, focus animation
   ═══════════════════════════════════════════════════════════════════ */
const FormInput = ({ id, icon, label, required, type = "text", ...props }) => {
  const [focused, setFocused] = useState(false);

  return (
    <div style={{ marginBottom: 18 }}>
      <label htmlFor={id} style={styles.label}>
        {label} {required && <span style={{ color: "var(--danger)" }}>*</span>}
      </label>
      <div style={{ position: "relative" }}>
        <span
          style={{
            position: "absolute",
            left: 14,
            top: "50%",
            transform: "translateY(-50%)",
            color: focused ? "var(--primary)" : "var(--text-muted)",
            transition: "color 0.25s ease",
            display: "flex",
            pointerEvents: "none",
          }}
        >
          {icon}
        </span>
        <input
          id={id}
          type={type}
          {...props}
          onFocus={(e) => {
            setFocused(true);
            props.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            props.onBlur?.(e);
          }}
          style={{
            ...styles.input,
            paddingLeft: 44,
            borderColor: focused ? "var(--primary)" : "rgba(255,255,255,0.1)",
            boxShadow: focused
              ? "0 0 0 3px rgba(34,197,94,0.12), 0 4px 16px rgba(0,0,0,0.1)"
              : "0 2px 8px rgba(0,0,0,0.06)",
            ...(props.style || {}),
          }}
          aria-required={required ? "true" : undefined}
        />
      </div>
    </div>
  );
};

/* ═══════════════════════════════════════════════════════════════════
   MAIN LOGIN COMPONENT
   ═══════════════════════════════════════════════════════════════════ */
const Login = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = location.state?.from || "/dashboard";

  const [isLogin, setIsLogin] = useState(true);

  // Form states
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [restaurantName, setRestaurantName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  // UX states
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // Welcome animation state
  const [showWelcome, setShowWelcome] = useState(false);
  const [welcomeName, setWelcomeName] = useState("");

  const firstInputRef = useRef(null);

  // Auto-focus first input on mode switch
  useEffect(() => {
    const t = setTimeout(() => firstInputRef.current?.focus(), 280);
    return () => clearTimeout(t);
  }, [isLogin]);

  const handleAuth = async () => {
    if (isLogin) {
      if (!username.trim() || !password.trim()) {
        toast.error("Debes ingresar usuario y contraseña");
        return;
      }
    } else {
      if (!username.trim() || !email.trim() || !password.trim() || !restaurantName.trim()) {
        toast.error("Todos los campos son obligatorios para el registro");
        return;
      }
    }

    try {
      setLoading(true);
      setError("");

      let authData;

      if (!isLogin) {
        await authService.register(username, email, password, restaurantName, phone, address);
        authData = await authService.login(email, password);
        setWelcomeName(username);
      } else {
        authData = await authService.login(username, password);
        setWelcomeName(username.split("@")[0]);
      }

      localStorage.setItem("token", authData.access_token);
      setShowWelcome(true);

      setTimeout(() => {
        navigate(redirectTo, { replace: true });
      }, 2800);
    } catch (err) {
      console.error(err);
      const detail = err.response?.data?.detail;
      const fallbackMsg = isLogin
        ? "Usuario o contraseña incorrectos"
        : "Error al registrar la cuenta";
      toast.error(detail || fallbackMsg);
      setError(detail || "Ha ocurrido un error inesperado.");
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter") handleAuth();
  };

  /* ───────────────── WELCOME SCREEN ───────────────── */
  if (showWelcome) {
    return (
      <AnimatePresence>
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.5 }}
          style={styles.welcomeOverlay}
        >
          <ParticleBackground />

          {/* Morphing gradient blob */}
          <div style={{
            position: "absolute",
            width: 600,
            height: 600,
            borderRadius: "50%",
            background: "radial-gradient(circle, rgba(34,197,94,0.2) 0%, transparent 70%)",
            filter: "blur(60px)",
            animation: "float 8s ease-in-out infinite",
          }} />

          <motion.div
            initial={{ y: 40, opacity: 0, scale: 0.9 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            transition={{ delay: 0.2, duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
            style={styles.welcomeContent}
          >
            {/* Animated ring */}
            <motion.div
              initial={{ scale: 0, rotate: -30 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{ delay: 0.35, type: "spring", stiffness: 200, damping: 15 }}
              style={styles.welcomeRing}
            >
              <motion.div
                animate={{ rotate: 360 }}
                transition={{ repeat: Infinity, duration: 20, ease: "linear" }}
                style={styles.welcomeRingBorder}
              />
              <div style={styles.welcomeIconInner}>
                <IconSparkles />
              </div>
            </motion.div>

            <motion.h1
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.55, duration: 0.5 }}
              style={styles.welcomeTitle}
            >
              ¡Bienvenido, {welcomeName}!
            </motion.h1>

            <motion.p
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.75, duration: 0.4 }}
              style={styles.welcomeSubtitle}
            >
              Preparando tu espacio de trabajo…
            </motion.p>

            {/* Animated progress bar */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.9 }}
              style={styles.progressBarOuter}
            >
              <motion.div
                initial={{ width: "0%" }}
                animate={{ width: "100%" }}
                transition={{ delay: 1.0, duration: 1.6, ease: [0.4, 0, 0.2, 1] }}
                style={styles.progressBarInner}
              />
            </motion.div>
          </motion.div>
        </motion.div>
      </AnimatePresence>
    );
  }

  /* ───────────────── MAIN LOGIN SCREEN ───────────────── */
  return (
    <div style={styles.page}>
      {/* Particle animated background */}
      <ParticleBackground />

      {/* Gradient orbs */}
      <div style={{ ...styles.orb, width: 700, height: 700, background: "radial-gradient(circle, rgba(34,197,94,0.12) 0%, transparent 70%)", top: "-20%", left: "-15%", animationDuration: "14s" }} />
      <div style={{ ...styles.orb, width: 550, height: 550, background: "radial-gradient(circle, rgba(59,130,246,0.10) 0%, transparent 70%)", bottom: "-15%", right: "-10%", animationDuration: "18s", animationDirection: "reverse" }} />
      <div style={{ ...styles.orb, width: 400, height: 400, background: "radial-gradient(circle, rgba(168,85,247,0.08) 0%, transparent 70%)", top: "50%", left: "50%", transform: "translate(-50%, -50%)", animationDuration: "22s" }} />

      <motion.div
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
        style={styles.shell}
      >
        {/* ═══════════ LEFT PANEL — Brand & Features ═══════════ */}
        <div style={styles.leftPanel}>
          {/* Decorative grid pattern */}
          <div style={styles.gridPattern} />

          {/* Top: logo + brand */}
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2, duration: 0.5 }}
          >
            <div style={styles.logoArea}>
              <img src="/logo.png" alt="Rivelys — Plataforma de Gestión" style={styles.logoImg} />
            </div>
            <div style={styles.heroText}>
              <h2 style={styles.heroTitle}>
                <TypeWriter
                  words={[
                    "Gestiona tu restaurante.",
                    "Analiza tus ventas.",
                    "Optimiza tu operación.",
                    "Controla tu inventario.",
                  ]}
                  speed={75}
                  pause={2500}
                />
              </h2>
              <p style={styles.heroSubtitle}>
                La plataforma inteligente que impulsa el éxito de tu negocio gastronómico.
              </p>
            </div>
          </motion.div>

          {/* Feature cards */}
          <div style={styles.featureGrid}>
            {features.map((f, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.4 + i * 0.1, duration: 0.45, ease: "easeOut" }}
                whileHover={{ y: -3, boxShadow: "0 8px 32px rgba(0,0,0,0.3)" }}
                style={{ ...styles.featureCard, background: f.gradient }}
              >
                <div style={styles.featureIconCircle}>{f.icon}</div>
                <div>
                  <p style={styles.featureTitle}>{f.title}</p>
                  <p style={styles.featureDesc}>{f.desc}</p>
                </div>
              </motion.div>
            ))}
          </div>

          {/* Bottom: trust badge */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.9, duration: 0.5 }}
            style={styles.trustBadge}
          >
            <div style={styles.trustDots}>
              {[...Array(3)].map((_, i) => (
                <div key={i} style={{
                  width: 28,
                  height: 28,
                  borderRadius: "50%",
                  border: "2px solid rgba(34,197,94,0.3)",
                  background: `linear-gradient(135deg, hsl(${140 + i * 20}, 70%, ${35 + i * 8}%), hsl(${140 + i * 20}, 60%, ${25 + i * 8}%))`,
                  marginLeft: i > 0 ? -8 : 0,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: 11,
                  color: "#fff",
                  fontWeight: 700,
                }}>{["R", "I", "V"][i]}</div>
              ))}
            </div>
            <p style={styles.trustText}>
              Más de <strong style={{ color: "var(--primary)" }}>500 restaurantes</strong> confían en nosotros
            </p>
          </motion.div>
        </div>

        {/* ═══════════ RIGHT PANEL — Auth Form ═══════════ */}
        <div style={styles.rightPanel}>
          <div style={styles.formCard}>

            {/* Header with animated icon */}
            <div style={styles.formHeader}>
              <motion.div
                key={isLogin ? "login" : "register"}
                initial={{ scale: 0.5, opacity: 0, rotate: -20 }}
                animate={{ scale: 1, opacity: 1, rotate: 0 }}
                transition={{ type: "spring", stiffness: 300, damping: 18 }}
                style={styles.headerIcon}
              >
                {isLogin ? <IconLock /> : <IconSparkles />}
              </motion.div>
              <AnimatePresence mode="wait">
                <motion.div
                  key={isLogin ? "t-login" : "t-reg"}
                  initial={{ opacity: 0, x: 10 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -10 }}
                  transition={{ duration: 0.2 }}
                >
                  <h1 style={styles.formTitle}>
                    {isLogin ? "Bienvenido de vuelta" : "Crea tu cuenta"}
                  </h1>
                  <p style={styles.formSubtitle}>
                    {isLogin
                      ? "Ingresa tus credenciales para continuar."
                      : "Empieza a gestionar tu restaurante hoy."}
                  </p>
                </motion.div>
              </AnimatePresence>
            </div>

            {/* Tab toggle */}
            <div style={styles.toggleWrap} role="group" aria-label="Modo de autenticación">
              <motion.div
                layout
                style={{
                  ...styles.toggleSlider,
                  left: isLogin ? 4 : "calc(50% - 0px)",
                }}
                transition={{ type: "spring", stiffness: 400, damping: 30 }}
              />
              <button
                id="btn-login-tab"
                style={{ ...styles.toggleBtn, color: isLogin ? "#fff" : "var(--text-muted)" }}
                onClick={() => { setIsLogin(true); setError(""); }}
                aria-pressed={isLogin}
              >
                Ingresar
              </button>
              <button
                id="btn-register-tab"
                style={{ ...styles.toggleBtn, color: !isLogin ? "#fff" : "var(--text-muted)" }}
                onClick={() => { setIsLogin(false); setError(""); }}
                aria-pressed={!isLogin}
              >
                Registrarse
              </button>
            </div>

            {/* Error alert */}
            <AnimatePresence>
              {error && (
                <motion.div
                  initial={{ opacity: 0, y: -8, height: 0, marginBottom: 0 }}
                  animate={{ opacity: 1, y: 0, height: "auto", marginBottom: 16 }}
                  exit={{ opacity: 0, y: -8, height: 0, marginBottom: 0 }}
                  transition={{ duration: 0.25 }}
                  style={styles.errorBox}
                  role="alert"
                  aria-live="assertive"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ flexShrink: 0 }}>
                    <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>
                  </svg>
                  {error}
                </motion.div>
              )}
            </AnimatePresence>

            {/* Form body with animated transitions */}
            <AnimatePresence mode="wait">
              <motion.div
                key={isLogin ? "login-fields" : "register-fields"}
                initial={{ opacity: 0, x: isLogin ? -20 : 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: isLogin ? 20 : -20 }}
                transition={{ duration: 0.25, ease: "easeInOut" }}
              >
                {!isLogin && (
                  <>
                    <FormInput
                      ref={firstInputRef}
                      id="field-username"
                      icon={<IconUser />}
                      label="Nombre de usuario"
                      required
                      autoComplete="username"
                      placeholder="Ej. juanito123"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      onKeyDown={handleKeyDown}
                    />
                    <FormInput
                      id="field-restaurant"
                      icon={<IconStore />}
                      label="Nombre del restaurante"
                      required
                      placeholder="Ej. La Parrilla de Juan"
                      value={restaurantName}
                      onChange={(e) => setRestaurantName(e.target.value)}
                      onKeyDown={handleKeyDown}
                    />
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                      <FormInput
                        id="field-phone"
                        icon={<IconPhone />}
                        label="Teléfono"
                        type="tel"
                        autoComplete="tel"
                        placeholder="300 123 4567"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        onKeyDown={handleKeyDown}
                      />
                      <FormInput
                        id="field-address"
                        icon={<IconMapPin />}
                        label="Dirección"
                        placeholder="Calle 10 # 5-20"
                        value={address}
                        onChange={(e) => setAddress(e.target.value)}
                        onKeyDown={handleKeyDown}
                      />
                    </div>
                  </>
                )}

                {/* Email / Username */}
                <FormInput
                  ref={isLogin ? firstInputRef : null}
                  id="field-email"
                  icon={<IconMail />}
                  label={isLogin ? "Usuario o correo" : "Correo electrónico"}
                  required
                  type={isLogin ? "text" : "email"}
                  autoComplete={isLogin ? "username" : "email"}
                  placeholder={isLogin ? "admin@restaurante.com" : "tu@correo.com"}
                  value={isLogin ? username : email}
                  onChange={(e) => isLogin ? setUsername(e.target.value) : setEmail(e.target.value)}
                  onKeyDown={handleKeyDown}
                />

                {/* Password */}
                <div style={{ marginBottom: 18 }}>
                  <label htmlFor="field-password" style={styles.label}>
                    Contraseña <span style={{ color: "var(--danger)" }}>*</span>
                  </label>
                  <div style={{ position: "relative" }}>
                    <span style={{
                      position: "absolute",
                      left: 14,
                      top: "50%",
                      transform: "translateY(-50%)",
                      color: "var(--text-muted)",
                      display: "flex",
                      pointerEvents: "none",
                    }}>
                      <IconLock />
                    </span>
                    <input
                      id="field-password"
                      type={showPassword ? "text" : "password"}
                      autoComplete={isLogin ? "current-password" : "new-password"}
                      placeholder={isLogin ? "Ingresa tu contraseña" : "Mínimo 8 caracteres"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      onKeyDown={handleKeyDown}
                      style={{ ...styles.input, paddingLeft: 44, paddingRight: 52 }}
                      aria-required="true"
                    />
                    <button
                      type="button"
                      id="btn-toggle-password"
                      style={styles.eyeBtn}
                      onClick={() => setShowPassword((p) => !p)}
                      aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                    >
                      {showPassword ? <IconEyeOff /> : <IconEye />}
                    </button>
                  </div>
                </div>

                {/* Submit CTA */}
                <motion.button
                  id="btn-submit-auth"
                  onClick={handleAuth}
                  disabled={loading}
                  whileHover={!loading ? {
                    scale: 1.02,
                    boxShadow: "0 20px 50px rgba(34,197,94,0.35), 0 0 0 1px rgba(34,197,94,0.2)",
                  } : {}}
                  whileTap={!loading ? { scale: 0.98 } : {}}
                  style={{ ...styles.ctaBtn, ...(loading ? styles.ctaBtnDisabled : {}) }}
                  aria-busy={loading}
                >
                  {loading ? (
                    <span style={{ display: "flex", alignItems: "center", gap: 10 }}>
                      <motion.span
                        animate={{ rotate: 360 }}
                        transition={{ repeat: Infinity, duration: 0.75, ease: "linear" }}
                        style={styles.spinner}
                      />
                      Procesando…
                    </span>
                  ) : (
                    <span style={{ display: "flex", alignItems: "center", gap: 10 }}>
                      {isLogin ? "Ingresar al sistema" : "Crear mi cuenta"}
                      <motion.span
                        animate={{ x: [0, 4, 0] }}
                        transition={{ repeat: Infinity, duration: 1.5, ease: "easeInOut" }}
                        style={{ display: "flex" }}
                      >
                        <IconArrowRight />
                      </motion.span>
                    </span>
                  )}
                </motion.button>

                {/* Security badge */}
                <div style={styles.securityBadge}>
                  <span style={{ color: "var(--primary)", display: "flex" }}><IconShield /></span>
                  <span>Conexión encriptada SSL · Rivelys 2025</span>
                </div>

                {/* Switch mode */}
                <p style={styles.footerText}>
                  {isLogin ? "¿No tienes una cuenta?" : "¿Ya tienes una cuenta?"}{" "}
                  <button
                    id="btn-switch-mode"
                    style={styles.footerLink}
                    onClick={() => { setIsLogin(!isLogin); setError(""); }}
                  >
                    {isLogin ? "Regístrate gratis" : "Inicia sesión"}
                  </button>
                </p>
              </motion.div>
            </AnimatePresence>

          </div>
        </div>
      </motion.div>

      {/* Mobile-only: bottom brand */}
      <p style={styles.mobileCredit}>
        Hecho con ❤️ por <strong>Rivelys</strong>
      </p>
    </div>
  );
};

/* ═══════════════════════════════════════════════════════════════════
   STYLES
   ═══════════════════════════════════════════════════════════════════ */
const styles = {
  /* ─── Page ─── */
  page: {
    minHeight: "100dvh",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    padding: "20px",
    boxSizing: "border-box",
    background: "linear-gradient(145deg, #070d1a 0%, #0c1528 40%, #0a1222 100%)",
    position: "relative",
    overflow: "hidden",
  },

  orb: {
    position: "absolute",
    borderRadius: "50%",
    filter: "blur(80px)",
    pointerEvents: "none",
    animation: "float 13s ease-in-out infinite",
  },

  /* ─── Shell ─── */
  shell: {
    position: "relative",
    zIndex: 1,
    width: "100%",
    maxWidth: 1160,
    display: "grid",
    gridTemplateColumns: "1.1fr 0.9fr",
    background: "rgba(14,23,42,0.65)",
    backdropFilter: "blur(30px) saturate(180%)",
    WebkitBackdropFilter: "blur(30px) saturate(180%)",
    border: "1px solid rgba(255,255,255,0.07)",
    borderRadius: 24,
    overflow: "hidden",
    boxShadow: "0 40px 100px rgba(0,0,0,0.6), 0 0 0 1px rgba(255,255,255,0.03) inset, 0 0 80px rgba(34,197,94,0.04)",
  },

  /* ─── Left Panel ─── */
  leftPanel: {
    background: "linear-gradient(160deg, #060e1e 0%, #0b1a30 50%, #081425 100%)",
    padding: "44px 40px",
    display: "flex",
    flexDirection: "column",
    justifyContent: "space-between",
    minHeight: 680,
    boxSizing: "border-box",
    borderRight: "1px solid rgba(255,255,255,0.05)",
    position: "relative",
    overflow: "hidden",
  },
  gridPattern: {
    position: "absolute",
    inset: 0,
    backgroundImage:
      "linear-gradient(rgba(34,197,94,0.03) 1px, transparent 1px), linear-gradient(90deg, rgba(34,197,94,0.03) 1px, transparent 1px)",
    backgroundSize: "48px 48px",
    pointerEvents: "none",
  },
  logoArea: {
    display: "flex",
    alignItems: "center",
    marginBottom: 8,
  },
  logoImg: {
    width: "100%",
    maxWidth: 180,
    height: "auto",
    objectFit: "contain",
    filter: "drop-shadow(0 0 24px rgba(34,197,94,0.2))",
  },
  heroText: {
    marginTop: 16,
  },
  heroTitle: {
    margin: "0 0 12px",
    fontSize: 26,
    fontWeight: 700,
    color: "#fff",
    lineHeight: 1.35,
    letterSpacing: "-0.02em",
    minHeight: 72,
  },
  heroSubtitle: {
    margin: 0,
    fontSize: 14,
    color: "rgba(255,255,255,0.45)",
    lineHeight: 1.7,
    maxWidth: 340,
  },

  /* Feature grid */
  featureGrid: {
    display: "grid",
    gridTemplateColumns: "1fr 1fr",
    gap: 12,
    padding: "20px 0",
  },
  featureCard: {
    padding: "18px 16px",
    borderRadius: 16,
    border: "1px solid rgba(255,255,255,0.06)",
    display: "flex",
    flexDirection: "column",
    gap: 12,
    cursor: "default",
    transition: "all 0.3s ease",
  },
  featureIconCircle: {
    width: 38,
    height: 38,
    borderRadius: 10,
    background: "rgba(255,255,255,0.06)",
    border: "1px solid rgba(255,255,255,0.08)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    color: "var(--primary)",
  },
  featureTitle: {
    margin: "0 0 4px",
    fontSize: 13,
    fontWeight: 700,
    color: "#fff",
    letterSpacing: "0.01em",
  },
  featureDesc: {
    margin: 0,
    fontSize: 11.5,
    color: "rgba(255,255,255,0.4)",
    lineHeight: 1.5,
  },

  /* Trust badge */
  trustBadge: {
    display: "flex",
    alignItems: "center",
    gap: 14,
    paddingTop: 16,
    borderTop: "1px solid rgba(255,255,255,0.06)",
  },
  trustDots: {
    display: "flex",
    flexShrink: 0,
  },
  trustText: {
    margin: 0,
    fontSize: 12.5,
    color: "rgba(255,255,255,0.4)",
    lineHeight: 1.5,
  },

  /* ─── Right Panel ─── */
  rightPanel: {
    padding: "40px 36px",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    background: "rgba(15,23,42,0.5)",
  },
  formCard: {
    width: "100%",
    maxWidth: 420,
  },

  /* Form header */
  formHeader: {
    display: "flex",
    alignItems: "flex-start",
    gap: 14,
    marginBottom: 28,
  },
  headerIcon: {
    width: 50,
    height: 50,
    borderRadius: 14,
    background: "linear-gradient(135deg, rgba(34,197,94,0.15), rgba(34,197,94,0.05))",
    border: "1px solid rgba(34,197,94,0.2)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    color: "var(--primary)",
    flexShrink: 0,
  },
  formTitle: {
    margin: "0 0 6px",
    fontSize: 24,
    fontWeight: 800,
    color: "#fff",
    letterSpacing: "-0.025em",
  },
  formSubtitle: {
    margin: 0,
    fontSize: 13.5,
    color: "var(--text-muted)",
    lineHeight: 1.6,
  },

  /* Toggle */
  toggleWrap: {
    display: "flex",
    position: "relative",
    background: "rgba(255,255,255,0.04)",
    padding: 4,
    borderRadius: 14,
    marginBottom: 24,
    border: "1px solid rgba(255,255,255,0.08)",
  },
  toggleSlider: {
    position: "absolute",
    top: 4,
    width: "calc(50% - 4px)",
    height: "calc(100% - 8px)",
    borderRadius: 10,
    background: "linear-gradient(135deg, rgba(34,197,94,0.2), rgba(34,197,94,0.1))",
    border: "1px solid rgba(34,197,94,0.25)",
    zIndex: 0,
  },
  toggleBtn: {
    flex: 1,
    background: "transparent",
    border: "none",
    padding: "11px",
    fontWeight: 700,
    fontSize: 13.5,
    borderRadius: 10,
    cursor: "pointer",
    transition: "color 0.25s ease",
    position: "relative",
    zIndex: 1,
    fontFamily: "inherit",
  },

  /* Error */
  errorBox: {
    color: "var(--danger)",
    background: "rgba(239,68,68,0.08)",
    border: "1px solid rgba(239,68,68,0.2)",
    padding: "12px 14px",
    borderRadius: 12,
    fontSize: 13,
    lineHeight: 1.5,
    overflow: "hidden",
    display: "flex",
    alignItems: "center",
    gap: 10,
  },

  /* Form elements */
  label: {
    display: "block",
    marginBottom: 7,
    color: "rgba(255,255,255,0.7)",
    fontSize: 12.5,
    fontWeight: 600,
    letterSpacing: "0.02em",
    textTransform: "uppercase",
  },
  input: {
    width: "100%",
    padding: "14px 14px",
    borderRadius: 12,
    border: "1.5px solid rgba(255,255,255,0.1)",
    background: "rgba(255,255,255,0.03)",
    color: "#fff",
    boxSizing: "border-box",
    fontSize: 14,
    outline: "none",
    transition: "all 0.25s ease",
    touchAction: "manipulation",
    fontFamily: "inherit",
  },
  eyeBtn: {
    position: "absolute",
    right: 10,
    top: "50%",
    transform: "translateY(-50%)",
    background: "rgba(255,255,255,0.04)",
    border: "1px solid rgba(255,255,255,0.06)",
    color: "var(--text-muted)",
    cursor: "pointer",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    width: 36,
    height: 36,
    borderRadius: 8,
    transition: "all 0.2s ease",
    padding: 0,
  },

  /* CTA */
  ctaBtn: {
    width: "100%",
    padding: "15px",
    border: "none",
    borderRadius: 14,
    background: "linear-gradient(135deg, #22c55e 0%, #16a34a 50%, #15803d 100%)",
    color: "#fff",
    cursor: "pointer",
    fontWeight: 800,
    fontSize: 15,
    marginTop: 6,
    marginBottom: 18,
    transition: "all 0.25s ease",
    letterSpacing: "0.01em",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    minHeight: 52,
    touchAction: "manipulation",
    fontFamily: "inherit",
    position: "relative",
    overflow: "hidden",
  },
  ctaBtnDisabled: {
    opacity: 0.6,
    cursor: "not-allowed",
    filter: "saturate(0.5)",
  },
  spinner: {
    display: "block",
    width: 18,
    height: 18,
    border: "2.5px solid rgba(255,255,255,0.3)",
    borderTopColor: "#fff",
    borderRadius: "50%",
    flexShrink: 0,
  },

  /* Security */
  securityBadge: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    color: "var(--text-muted)",
    fontSize: 11.5,
    background: "rgba(255,255,255,0.03)",
    border: "1px solid rgba(255,255,255,0.06)",
    borderRadius: 10,
    padding: "10px 14px",
    marginBottom: 18,
  },

  /* Footer */
  footerText: {
    textAlign: "center",
    fontSize: 13.5,
    color: "var(--text-muted)",
    margin: 0,
  },
  footerLink: {
    background: "none",
    border: "none",
    color: "var(--primary)",
    fontWeight: 700,
    cursor: "pointer",
    fontSize: 13.5,
    padding: 0,
    textDecoration: "none",
    transition: "all 0.2s ease",
    fontFamily: "inherit",
    borderBottom: "1px solid transparent",
  },

  /* Mobile credit */
  mobileCredit: {
    position: "fixed",
    bottom: 16,
    left: 0,
    right: 0,
    textAlign: "center",
    fontSize: 11,
    color: "rgba(255,255,255,0.2)",
    zIndex: 0,
    margin: 0,
    display: "none", // shown via media query in CSS
  },

  /* ─── Welcome Overlay ─── */
  welcomeOverlay: {
    position: "fixed",
    inset: 0,
    background: "linear-gradient(145deg, #070d1a 0%, #0c1528 40%, #0a1222 100%)",
    zIndex: 9999,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  welcomeContent: {
    textAlign: "center",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: 20,
    zIndex: 1,
  },
  welcomeRing: {
    width: 96,
    height: 96,
    borderRadius: 28,
    position: "relative",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
  },
  welcomeRingBorder: {
    position: "absolute",
    inset: 0,
    borderRadius: 28,
    border: "2px solid transparent",
    borderTopColor: "var(--primary)",
    borderRightColor: "rgba(34,197,94,0.3)",
  },
  welcomeIconInner: {
    width: 72,
    height: 72,
    borderRadius: 22,
    background: "linear-gradient(135deg, rgba(34,197,94,0.15), rgba(34,197,94,0.05))",
    border: "1px solid rgba(34,197,94,0.2)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    color: "#22c55e",
    boxShadow: "0 0 50px rgba(34,197,94,0.15)",
  },
  welcomeTitle: {
    fontSize: 38,
    fontWeight: 800,
    margin: 0,
    background: "linear-gradient(135deg, #22c55e 0%, #34d399 50%, #6ee7b7 100%)",
    WebkitBackgroundClip: "text",
    WebkitTextFillColor: "transparent",
    letterSpacing: "-0.03em",
  },
  welcomeSubtitle: {
    fontSize: 16,
    color: "var(--text-muted)",
    margin: 0,
  },
  progressBarOuter: {
    width: 200,
    height: 4,
    borderRadius: 4,
    background: "rgba(255,255,255,0.06)",
    overflow: "hidden",
    marginTop: 8,
  },
  progressBarInner: {
    height: "100%",
    borderRadius: 4,
    background: "linear-gradient(90deg, #22c55e, #34d399)",
    boxShadow: "0 0 12px rgba(34,197,94,0.4)",
  },
};

export default Login;