import Navbar from '@/components/layout/Navbar';
import AIAssistantWidget from '@/components/ai/AIAssistantWidget';

export default function ErpLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Navbar>{children}</Navbar>
      <AIAssistantWidget />
    </>
  );
}
