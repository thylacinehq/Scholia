import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';

const features = [
  {
    icon: '🧠',
    title: 'AI-Powered Notifications',
    desc: 'Smart priority filtering learns what matters. Reduce notification fatigue by 70%. Only urgent things break through.',
    tag: 'Core Differentiator',
    color: 'from-violet-500 to-purple-600',
  },
  {
    icon: '🧵',
    title: 'Inline Visible Threads',
    desc: 'Thread replies shown directly in the channel — no hidden conversations, no Activity tab, no missed context.',
    tag: 'Core Differentiator',
    color: 'from-blue-500 to-cyan-500',
  },
  {
    icon: '🔍',
    title: 'Semantic Search',
    desc: 'Ask "what did we decide about pricing?" in plain English. Full history on every plan. No paywalls on your own data.',
    tag: 'Core Differentiator',
    color: 'from-emerald-500 to-teal-500',
  },
  {
    icon: '🎯',
    title: 'Focus Mode',
    desc: 'Built-in deep work timer. Notifications batched, status auto-set, AI catch-up summary when you return.',
    tag: 'Core Differentiator',
    color: 'from-amber-500 to-orange-500',
  },
  {
    icon: '📹',
    title: 'Superior Huddles',
    desc: 'Audio/video with screen sharing, annotation tools, recording, and auto-transcription. No extra app needed.',
    tag: 'Built In',
    color: 'from-rose-500 to-pink-500',
  },
  {
    icon: '🆓',
    title: 'Generous Free Tier',
    desc: 'Full message history. Full semantic search. No 90-day limit. We monetize on team size, not your data.',
    tag: 'Free',
    color: 'from-pulse-500 to-violet-500',
  },
];

const stats = [
  { value: '99.95%', label: 'Uptime SLA' },
  { value: '< 500ms', label: 'Message delivery' },
  { value: '70%', label: 'Less notification noise' },
];

const comparison = [
  { feature: 'Smart AI notifications', slack: false, teams: false, discord: false, pulse: true },
  { feature: 'Inline visible threads', slack: false, teams: 'partial', discord: false, pulse: true },
  { feature: 'Semantic search', slack: false, teams: false, discord: false, pulse: true },
  { feature: 'Focus mode + AI catch-up', slack: 'basic', teams: 'basic', discord: false, pulse: true },
  { feature: 'Free message history', slack: false, teams: true, discord: true, pulse: true },
  { feature: 'Screen annotation in calls', slack: false, teams: true, discord: true, pulse: true },
];

function CheckIcon({ val }: { val: boolean | string }) {
  if (val === true) return <span className="text-emerald-400 font-bold">✓</span>;
  if (val === 'partial' || val === 'basic') return <span className="text-amber-400 text-xs font-medium">Partial</span>;
  return <span className="text-dark-600">—</span>;
}

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-dark-950 text-dark-50 overflow-auto">
      {/* Nav */}
      <nav className="border-b border-dark-800/60 backdrop-blur-sm sticky top-0 z-50 bg-dark-950/90">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-pulse-500 to-violet-600 flex items-center justify-center text-white font-bold text-sm shadow-lg">
              P
            </div>
            <span className="text-lg font-bold text-white">Pulse</span>
          </div>
          <div className="hidden md:flex items-center gap-8 text-sm text-dark-400">
            <a href="#features" className="hover:text-white transition-colors">Features</a>
            <a href="#compare" className="hover:text-white transition-colors">vs Slack</a>
            <a href="#pricing" className="hover:text-white transition-colors">Pricing</a>
          </div>
          <div className="flex items-center gap-3">
            <Link to="/login" className="text-sm text-dark-300 hover:text-white transition-colors font-medium">
              Sign in
            </Link>
          </div>
        </div>
      </nav>

      {/* Hero */}
      <section className="hero-gradient relative overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_rgba(99,102,241,0.15)_0%,_transparent_70%)]" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_bottom_right,_rgba(139,92,246,0.1)_0%,_transparent_60%)]" />
        {/* Animated dots pattern */}
        <div className="absolute inset-0 opacity-[0.03]"
          style={{ backgroundImage: 'radial-gradient(circle, #fff 1px, transparent 1px)', backgroundSize: '32px 32px' }} />

        <div className="relative max-w-7xl mx-auto px-6 py-24 md:py-36 text-center">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
          >
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-pulse-500/10 border border-pulse-500/20 text-pulse-400 text-xs font-semibold mb-8">
              <span className="w-1.5 h-1.5 rounded-full bg-pulse-400 animate-pulse" />
              Built for teams who do deep work
            </div>

            <h1 className="text-5xl md:text-7xl font-black text-white leading-[1.05] mb-6 tracking-tight">
              Communication that
              <br />
              <span className="gradient-text">respects your attention.</span>
            </h1>

            <p className="text-lg md:text-xl text-dark-400 max-w-2xl mx-auto mb-10 leading-relaxed">
              Pulse is the next-generation team messaging platform. AI-smart notifications, inline threads,
              semantic search, and a focus mode that actually works.
            </p>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
              <Link to="/login" className="btn-primary text-base px-7 py-3.5 rounded-xl shadow-xl shadow-pulse-500/30">
                Sign in to your workspace
              </Link>
              <a href="#features" className="btn-secondary text-base px-6 py-3.5 rounded-xl">
                See what's different →
              </a>
            </div>

            {/* Stats */}
            <div className="flex items-center justify-center gap-12 mt-16">
              {stats.map((s) => (
                <div key={s.label} className="text-center">
                  <div className="text-2xl md:text-3xl font-black text-white">{s.value}</div>
                  <div className="text-xs text-dark-500 mt-0.5 font-medium">{s.label}</div>
                </div>
              ))}
            </div>
          </motion.div>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="max-w-7xl mx-auto px-6 py-20 md:py-28">
        <div className="text-center mb-16">
          <h2 className="text-3xl md:text-4xl font-black text-white mb-4">
            Every feature built with intention
          </h2>
          <p className="text-dark-400 text-lg max-w-xl mx-auto">
            Not just another chat app. Pulse is designed around how great teams actually work.
          </p>
        </div>
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
          {features.map((f, i) => (
            <motion.div
              key={f.title}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.05 }}
              viewport={{ once: true }}
              className="card p-6 hover:border-dark-700 hover:-translate-y-0.5 transition-all duration-200 group"
            >
              <div className={`w-12 h-12 rounded-xl bg-gradient-to-br ${f.color} flex items-center justify-center text-xl mb-4 group-hover:scale-110 transition-transform duration-200`}>
                {f.icon}
              </div>
              <div className="flex items-start justify-between mb-2">
                <h3 className="font-bold text-white text-base">{f.title}</h3>
                <span className="badge badge-purple text-[10px] ml-2 shrink-0">{f.tag}</span>
              </div>
              <p className="text-dark-400 text-sm leading-relaxed">{f.desc}</p>
            </motion.div>
          ))}
        </div>
      </section>

      {/* Comparison */}
      <section id="compare" className="bg-dark-900/50 border-y border-dark-800">
        <div className="max-w-5xl mx-auto px-6 py-20">
          <div className="text-center mb-12">
            <h2 className="text-3xl md:text-4xl font-black text-white mb-4">
              How Pulse compares
            </h2>
            <p className="text-dark-400">We built what Slack users wished existed.</p>
          </div>
          <div className="card overflow-hidden">
            <table className="w-full">
              <thead>
                <tr className="border-b border-dark-800">
                  <th className="px-5 py-4 text-left text-sm font-semibold text-dark-400">Feature</th>
                  <th className="px-5 py-4 text-center text-sm font-semibold text-dark-500">Slack</th>
                  <th className="px-5 py-4 text-center text-sm font-semibold text-dark-500">Teams</th>
                  <th className="px-5 py-4 text-center text-sm font-semibold text-dark-500">Discord</th>
                  <th className="px-5 py-4 text-center text-sm font-bold text-pulse-400">Pulse ✦</th>
                </tr>
              </thead>
              <tbody>
                {comparison.map((row, i) => (
                  <tr key={row.feature} className={`border-b border-dark-800/50 ${i % 2 === 0 ? '' : 'bg-dark-800/20'}`}>
                    <td className="px-5 py-3.5 text-sm font-medium text-dark-200">{row.feature}</td>
                    <td className="px-5 py-3.5 text-center text-sm"><CheckIcon val={row.slack} /></td>
                    <td className="px-5 py-3.5 text-center text-sm"><CheckIcon val={row.teams} /></td>
                    <td className="px-5 py-3.5 text-center text-sm"><CheckIcon val={row.discord} /></td>
                    <td className="px-5 py-3.5 text-center text-sm font-bold text-emerald-400"><CheckIcon val={row.pulse} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="max-w-7xl mx-auto px-6 py-20 md:py-28">
        <div className="text-center mb-12">
          <h2 className="text-3xl md:text-4xl font-black text-white mb-4">Simple, honest pricing</h2>
          <p className="text-dark-400 max-w-xl mx-auto">We never hold your data hostage. Message history and search are free — forever.</p>
        </div>
        <div className="grid md:grid-cols-3 gap-6 max-w-4xl mx-auto">
          {[
            { name: 'Free', price: '$0', period: 'forever', features: ['Unlimited message history', 'Full semantic search', '5GB file storage', '1:1 huddles', 'Basic AI notifications', 'Up to 10 members'], cta: 'Get started free', highlight: false },
            { name: 'Pro', price: '$6', period: '/user/mo', features: ['Everything in Free', '20GB/user storage', 'Up to 25 huddle participants', 'Full AI classification', 'Focus mode + AI summaries', 'Scheduled focus blocks', 'Email support'], cta: 'Start free trial', highlight: true },
            { name: 'Business', price: '$12', period: '/user/mo', features: ['Everything in Pro', '100GB/user storage', 'Up to 100 huddle participants', 'Meeting recording', 'SSO / SAML', 'Admin controls + audit logs', 'Priority support'], cta: 'Contact sales', highlight: false },
          ].map((plan) => (
            <div key={plan.name} className={`card p-7 flex flex-col relative ${plan.highlight ? 'border-pulse-500 shadow-xl shadow-pulse-500/10' : ''}`}>
              {plan.highlight && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-1 bg-pulse-500 text-white text-xs font-bold rounded-full">
                  Most Popular
                </div>
              )}
              <div className="mb-6">
                <div className="text-sm font-semibold text-dark-400 mb-1">{plan.name}</div>
                <div className="flex items-end gap-1">
                  <span className="text-4xl font-black text-white">{plan.price}</span>
                  <span className="text-dark-500 text-sm mb-1">{plan.period}</span>
                </div>
              </div>
              <ul className="space-y-2.5 mb-8 flex-1">
                {plan.features.map((f) => (
                  <li key={f} className="flex items-start gap-2.5 text-sm text-dark-300">
                    <span className="text-emerald-400 mt-0.5 shrink-0">✓</span>
                    {f}
                  </li>
                ))}
              </ul>
              <Link to="/login" className={plan.highlight ? 'btn-primary text-center' : 'btn-secondary text-center'}>
                {plan.cta}
              </Link>
            </div>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="border-t border-dark-800 bg-dark-900/30">
        <div className="max-w-3xl mx-auto px-6 py-20 text-center">
          <h2 className="text-3xl md:text-4xl font-black text-white mb-4">
            Ready to reclaim your focus?
          </h2>
          <p className="text-dark-400 mb-8">Join teams that communicate with intention.</p>
          <Link to="/login" className="btn-primary text-base px-8 py-3.5 rounded-xl inline-block">
            Sign in to your workspace
          </Link>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-dark-800 py-8">
        <div className="max-w-7xl mx-auto px-6 flex items-center justify-between text-sm text-dark-600">
          <div className="flex items-center gap-2">
            <div className="w-5 h-5 rounded bg-gradient-to-br from-pulse-500 to-violet-600" />
            <span>Pulse — Communication that respects your attention</span>
          </div>
          <div>© 2026 Pulse. All rights reserved.</div>
        </div>
      </footer>
    </div>
  );
}
