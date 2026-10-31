/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { useERP } from '../../context/ERPContext';
import { Sparkles, X, Send, ShieldCheck, Loader2 } from 'lucide-react';

interface ChatMessage {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  timestamp: string;
}

export const AIAssistantDrawer: React.FC = () => {
  const {
    isAIAssistantOpen,
    setIsAIAssistantOpen,
    currentRole,
    currentStudent,
    activeStaffProfile,
    courses,
    kpis,
  } = useERP();

  const [prompt, setPrompt] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome-1',
      sender: 'assistant',
      text: 'Welcome to the Shivaji College (University of Delhi) Academic & Policy AI Assistant. Ask me about NEP-2020 UGCF credits, DU Ordinance VIII attendance rules, NAAC Grade A+ benchmarks, examination moderation, or your permitted role records.',
      timestamp: 'Ready',
    },
  ]);

  if (!isAIAssistantOpen) return null;

  const userName =
    currentRole === 'student' || currentRole === 'parent'
      ? currentStudent?.name || 'Student'
      : activeStaffProfile.name;

  const contextSummary =
    currentRole === 'student' || currentRole === 'parent'
      ? `Student: ${currentStudent?.name} (${currentStudent?.student_id}), Program: ${currentStudent?.program}, GPA: ${currentStudent?.gpa}, Attendance: ${currentStudent?.attendance_rate}%, Outstanding Fees: INR ${currentStudent?.outstanding_fees}.`
      : `Staff Member: ${activeStaffProfile.name} (${activeStaffProfile.staffId}), Role: ${currentRole}, Designation: ${activeStaffProfile.designation}, Scoped Courses: ${courses.map((c) => c.course_code).join(', ') || 'All'}, Campus Attendance Rate: ${kpis.campusAttendanceRate.toFixed(1)}%.`;

  const handleSend = async (customPrompt?: string) => {
    const queryText = (customPrompt ?? prompt).trim();
    if (!queryText || isLoading) return;

    const userMsg: ChatMessage = {
      id: 'usr-' + Date.now(),
      sender: 'user',
      text: queryText,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setMessages((prev) => [...prev, userMsg]);
    if (!customPrompt) setPrompt('');
    setIsLoading(true);

    try {
      const response = await fetch('/api/ai/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: queryText,
          role: currentRole,
          userName,
          contextSummary,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Failed to reach backend AI service.');
      }

      setMessages((prev) => [
        ...prev,
        {
          id: 'ai-' + Date.now(),
          sender: 'assistant',
          text: data.reply,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        {
          id: 'err-' + Date.now(),
          sender: 'assistant',
          text: `Unable to complete AI request: ${err?.message || 'Unknown error'}`,
          timestamp: 'Error',
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const quickPrompts =
    currentRole === 'student' || currentRole === 'parent'
      ? [
          'Am I eligible for DU semester exams based on my attendance?',
          'Explain DU NEP-2020 SGPA & credit calculation rules',
          'Summarize my current GPA, standing, and fee status',
        ]
      : [
          'Summarize NAAC Criterion II & III compliance for Shivaji College',
          'Draft an official examination moderation notice for faculty',
          'Explain DU Ordinance VIII attendance shortage condonation rules',
        ];

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex justify-end">
      <div className="w-full max-w-md bg-white h-full shadow-2xl border-l border-[#E6E1DA] flex flex-col">
        {/* Header */}
        <div className="p-4 bg-[#181114] text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#9E1B34] flex items-center justify-center">
              <Sparkles className="w-4 h-4 text-[#E5B869]" />
            </div>
            <div>
              <div className="text-xs font-bold">University Academic &amp; Policy AI</div>
              <div className="text-[10px] font-mono text-[#E5B869] flex items-center gap-1">
                <ShieldCheck className="w-3 h-3" />
                <span>Backend Gemini · Role-Scoped ({currentRole.toUpperCase()})</span>
              </div>
            </div>
          </div>
          <button
            onClick={() => setIsAIAssistantOpen(false)}
            className="p-1.5 rounded-lg text-[#C7BFC2] hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Quick Prompts */}
        <div className="p-3 bg-[#FAF8F5] border-b border-[#E6E1DA] space-y-1.5">
          <div className="text-[10px] font-mono uppercase text-[#635E56] font-bold">
            Suggested Role Queries
          </div>
          <div className="flex flex-wrap gap-1.5">
            {quickPrompts.map((qp) => (
              <button
                key={qp}
                type="button"
                onClick={() => handleSend(qp)}
                className="text-[11px] px-2.5 py-1 rounded-md bg-white hover:bg-[#FDF2F4] border border-[#E6E1DA] text-[#141413] font-medium text-left transition-colors cursor-pointer"
              >
                {qp}
              </button>
            ))}
          </div>
        </div>

        {/* Message List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#FAF8F5]/50">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${msg.sender === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[88%] rounded-xl p-3 text-xs leading-relaxed whitespace-pre-wrap ${
                  msg.sender === 'user'
                    ? 'bg-[#9E1B34] text-white'
                    : 'bg-white border border-[#E6E1DA] text-[#141413]'
                }`}
              >
                {msg.text}
              </div>
              <span className="text-[10px] font-mono text-[#8C857B] mt-1 px-1">{msg.timestamp}</span>
            </div>
          ))}
          {isLoading && (
            <div className="flex items-center gap-2 text-xs text-[#635E56] p-3 rounded-xl bg-white border border-[#E6E1DA] w-fit">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#9E1B34]" />
              <span>Consulting Shivaji College ERP Backend...</span>
            </div>
          )}
        </div>

        {/* Input Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
          className="p-3 border-t border-[#E6E1DA] bg-white flex items-center gap-2"
        >
          <input
            type="text"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Ask academic, policy, or accreditation question..."
            className="flex-1 h-10 px-3 rounded-lg border border-[#E6E1DA] bg-[#FAF8F5] text-xs text-[#141413]"
          />
          <button
            type="submit"
            disabled={isLoading || !prompt.trim()}
            className="h-10 px-4 rounded-lg bg-[#9E1B34] hover:bg-[#821429] disabled:opacity-40 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Ask</span>
          </button>
        </form>
      </div>
    </div>
  );
};
