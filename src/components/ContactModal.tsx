import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Check, Send, X } from 'lucide-react';
import { useSiteContent } from '../data/siteStore';

interface ContactModalProps {
  open: boolean;
  onClose: () => void;
}

const TOPICS = ['全职 / 顾问机会沟通', 'AI 智能体产品体验设计', '教育平台 / 数据可视化', '设计系统搭建'];

export function ContactModal({ open, onClose }: ContactModalProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [topic, setTopic] = useState(TOPICS[0]);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const prefersReduced = useReducedMotion();
  const { content } = useSiteContent();
  const profile = content.profile;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.includes('@')) {
      setError('请填写您的称呼与有效的联系邮箱。');
      return;
    }
    setError('');
    setSent(true);
  };

  const handleClose = () => {
    setSent(false);
    setError('');
    onClose();
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="contact-dialog-title"
          initial={prefersReduced ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={prefersReduced ? undefined : { opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={handleClose}
          className="fixed inset-0 z-50 bg-[#111111]/55 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-6"
        >
          <motion.div
            initial={prefersReduced ? false : { opacity: 0, y: 20, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={prefersReduced ? undefined : { opacity: 0, y: 14, scale: 0.98 }}
            transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-[#FAFAFA] rounded-t-2xl sm:rounded-2xl border border-[#E5E5E5] shadow-2xl p-6 sm:p-8"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="font-mono text-xs text-[#737373]">CONTACT · {profile.email}</p>
                <h2 id="contact-dialog-title" className="mt-1 text-xl font-semibold text-[#111111]">
                  联系 {profile.brandName}
                </h2>
              </div>
              <button
                type="button"
                onClick={handleClose}
                aria-label="关闭沟通窗口"
                className="w-10 h-10 rounded-lg bg-white border border-[#E5E5E5] flex items-center justify-center text-[#111111] hover:border-[#111111]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {sent ? (
              <div className="py-10 text-center space-y-4">
                <div className="w-11 h-11 rounded-full bg-[#EFEFEF] text-[#111111] mx-auto flex items-center justify-center">
                  <Check className="w-5 h-5" />
                </div>
                <h3 className="text-lg font-semibold text-[#111111]">信息已记录</h3>
                <p className="text-sm text-[#595959] max-w-sm mx-auto leading-relaxed">
                  感谢 {name}，我将尽快通过 {email} 与您取得联系，也可直接发信至 {profile.email}。
                </p>
                <button
                  type="button"
                  onClick={handleClose}
                  className="px-5 py-2.5 rounded-lg text-sm font-medium bg-[#111111] text-white hover:bg-[#333333] transition-colors"
                >
                  返回页面
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="mt-6 space-y-4">
                <div>
                  <label className="block text-xs font-medium text-[#111111] mb-2">沟通主题</label>
                  <div className="flex flex-wrap gap-2">
                    {TOPICS.map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setTopic(t)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                          topic === t
                            ? 'bg-[#111111] text-white border-[#111111]'
                            : 'bg-white text-[#595959] border-[#E5E5E5] hover:text-[#111111]'
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label htmlFor="c-name" className="block text-xs font-medium text-[#111111] mb-1">
                      您的称呼
                    </label>
                    <input
                      id="c-name"
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="姓名或称呼"
                      className="w-full px-3.5 py-2.5 text-sm rounded-lg bg-white border border-[#E5E5E5] focus:border-[#111111] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="c-email" className="block text-xs font-medium text-[#111111] mb-1">
                      联系邮箱
                    </label>
                    <input
                      id="c-email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@company.com"
                      className="w-full px-3.5 py-2.5 text-sm rounded-lg bg-white border border-[#E5E5E5] focus:border-[#111111] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="c-msg" className="block text-xs font-medium text-[#111111] mb-1">
                    简要说明（选填）
                  </label>
                  <textarea
                    id="c-msg"
                    rows={3}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="团队方向、岗位需求或项目背景..."
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg bg-white border border-[#E5E5E5] focus:border-[#111111] focus:outline-none resize-none"
                  />
                </div>

                {error && (
                  <p role="alert" className="text-xs font-medium text-[#111111]">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  className="w-full py-3 px-4 rounded-xl text-sm font-medium bg-[#111111] hover:bg-[#333333] text-white transition-colors inline-flex items-center justify-center gap-2"
                >
                  <Send className="w-4 h-4" />
                  <span>发送沟通意向</span>
                </button>
              </form>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
