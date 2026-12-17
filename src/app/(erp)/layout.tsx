import Navbar from '@/components/layout/Navbar';
import AIAssistantWidget from '@/components/ai/AIAssistantWidget';

export default function ErpLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#06090e] font-sans">
      <Navbar />
      <main className="flex-1 w-full max-w-[1800px] mx-auto">
        {children}
      </main>
      <AIAssistantWidget />
    </div>
  );
}
