import { useState, useEffect } from 'react';
import { Input, Button, message } from 'antd';
import { LockOutlined } from '@ant-design/icons';
import { getPassword } from '../store/settings';

function getBackground(): string {
  const hour = new Date().getHours();
  if (hour >= 6 && hour < 12) return '/background/light.png';
  if (hour >= 12 && hour < 18) return '/background/afternoon.png';
  return '/background/night.png';
}

interface Props {
  onUnlock: () => void;
}

export default function LockScreen({ onUnlock }: Props) {
  const [input, setInput] = useState('');
  const [unlocking, setUnlocking] = useState(false);
  const [hasPassword, setHasPassword] = useState(true);
  const [focused, setFocused] = useState(false);
  const bg = getBackground();

  useEffect(() => {
    getPassword().then((p) => {
      if (!p) {
        setTimeout(() => onUnlock(), 2000);
      } else {
        setHasPassword(true);
      }
    });
  }, []);

  const handleUnlock = async () => {
    const correct = await getPassword();
    if (input === correct) {
      setUnlocking(true);
      setTimeout(() => onUnlock(), 800);
    } else {
      message.error('密码错误');
      setInput('');
    }
  };

  if (!hasPassword) return null;

  return (
    <div
      className={`lock-screen ${unlocking ? 'lock-screen--unlock' : ''} ${focused ? 'lock-screen--blur' : ''}`}
      style={{ backgroundImage: `url(${bg})`, backgroundSize: 'cover', backgroundPosition: 'center', backgroundRepeat: 'no-repeat', backgroundAttachment: 'fixed' }}
    >
      <div className="lock-overlay" />

      <div className="lock-content">
        <div className="lock-castle">🏰</div>
        <div className="lock-title">海绵宝宝城堡</div>
        <div className="lock-subtitle">TakoHand</div>

        <div className="lock-input-row">
          <Input.Password
            prefix={<LockOutlined />}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onPressEnter={handleUnlock}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            placeholder="请输入密码"
            autoFocus
          />
          <Button type="primary" onClick={handleUnlock}>解锁</Button>
        </div>
      </div>
    </div>
  );
}
