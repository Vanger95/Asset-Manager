import React, { useEffect, useRef, useState } from "react";
import { useRoute } from "wouter";
import { useGetSession, getGetSessionQueryKey } from "@workspace/api-client-react";
import { useSSEChat } from "@/lib/use-sse-chat";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Send, User, Bot, FileText, ChevronDown, CheckCircle2 } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Badge } from "@/components/ui/badge";

export default function Chat() {
  const [, params] = useRoute("/chat/:sessionId");
  const sessionId = parseInt(params?.sessionId || "0");
  const scrollRef = useRef<HTMLDivElement>(null);
  
  const { data: session, isLoading: sessionLoading } = useGetSession(sessionId, {
    query: { enabled: !!sessionId, queryKey: getGetSessionQueryKey(sessionId) }
  });

  const { messages, setMessages, sendMessage, isLoading, error } = useSSEChat(sessionId);
  const [input, setInput] = useState("");

  // Initialize messages from session data once loaded
  const initRef = useRef(false);
  useEffect(() => {
    if (session && !initRef.current) {
      setMessages(session.messages || []);
      initRef.current = true;
    }
  }, [session, setMessages]);

  useEffect(() => {
    // Auto scroll to bottom
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || isLoading) return;
    const q = input;
    setInput("");
    sendMessage(q);
  };

  const getConfidenceColor = (score: number) => {
    if (score >= 0.8) return "bg-emerald-500/10 text-emerald-500 border-emerald-500/20";
    if (score >= 0.5) return "bg-yellow-500/10 text-yellow-500 border-yellow-500/20";
    return "bg-red-500/10 text-red-500 border-red-500/20";
  };

  if (sessionLoading && !initRef.current) {
    return (
      <div className="flex flex-col h-[calc(100vh-4rem)] p-6">
        <Skeleton className="h-8 w-48 mb-6" />
        <div className="flex-1 space-y-4">
          <Skeleton className="h-20 w-3/4 ml-auto" />
          <Skeleton className="h-32 w-3/4" />
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full min-h-[calc(100vh-4rem)] md:h-[100vh] bg-background">
      {/* Header */}
      <header className="px-6 py-4 border-b border-border bg-card/50 backdrop-blur sticky top-0 z-10 hidden md:block">
        <h1 className="text-xl font-bold truncate">{session?.title || "Chat Session"}</h1>
        <div className="text-xs text-muted-foreground flex gap-2 items-center mt-1">
          <FileText className="w-3 h-3" />
          {session?.documentIds.length} context documents
        </div>
      </header>

      {/* Messages */}
      <div 
        ref={scrollRef}
        className="flex-1 overflow-y-auto p-4 md:p-6 space-y-6 pb-32"
      >
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-muted-foreground space-y-4">
            <Bot className="w-12 h-12 opacity-50" />
            <p className="text-lg">Ask a question about your documents.</p>
          </div>
        ) : (
          messages.map((msg, idx) => (
            <div key={idx} className={`flex gap-4 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              
              {msg.role === 'assistant' && (
                <div className="w-8 h-8 rounded-md bg-primary/20 flex items-center justify-center shrink-0 mt-1">
                  <Bot className="w-5 h-5 text-primary" />
                </div>
              )}

              <div className={`max-w-[85%] md:max-w-[75%] space-y-2 ${msg.role === 'user' ? 'items-end' : 'items-start'}`}>
                <div className={`p-4 rounded-2xl text-sm md:text-base leading-relaxed whitespace-pre-wrap shadow-sm
                  ${msg.role === 'user' 
                    ? 'bg-primary text-primary-foreground rounded-tr-sm' 
                    : 'bg-card border border-border text-foreground rounded-tl-sm'
                  }`}
                >
                  {msg.content}
                  {msg.isStreaming && <span className="inline-block w-2 h-4 bg-primary/50 ml-1 animate-pulse" />}
                </div>

                {/* Sources & Confidence for Assistant */}
                {msg.role === 'assistant' && msg.sources && msg.sources.length > 0 && (
                  <div className="flex flex-col gap-2 w-full mt-2">
                    {msg.confidenceScore && (
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className={`text-xs px-2 py-0.5 font-medium ${getConfidenceColor(msg.confidenceScore)}`}>
                          <CheckCircle2 className="w-3 h-3 mr-1" />
                          {(msg.confidenceScore * 100).toFixed(0)}% Confidence
                        </Badge>
                      </div>
                    )}
                    
                    <Collapsible className="w-full">
                      <CollapsibleTrigger className="flex items-center text-xs text-muted-foreground hover:text-foreground transition-colors group">
                        <FileText className="w-3 h-3 mr-1.5" />
                        {msg.sources.length} Sources Used
                        <ChevronDown className="w-3 h-3 ml-1 group-data-[state=open]:rotate-180 transition-transform" />
                      </CollapsibleTrigger>
                      <CollapsibleContent className="mt-2 space-y-2">
                        {msg.sources.map((src: any, sIdx: number) => (
                          <div key={sIdx} className="p-3 rounded-md bg-muted/30 border border-border text-xs text-muted-foreground">
                            <div className="font-medium text-foreground mb-1 flex items-center gap-2">
                              {src.documentName} 
                              {src.pageNumber && <span className="text-[10px] bg-muted px-1.5 rounded">p. {src.pageNumber}</span>}
                            </div>
                            <div className="italic border-l-2 border-primary/30 pl-2 py-0.5">"{src.chunkText}"</div>
                          </div>
                        ))}
                      </CollapsibleContent>
                    </Collapsible>
                  </div>
                )}
              </div>

              {msg.role === 'user' && (
                <div className="w-8 h-8 rounded-md bg-secondary flex items-center justify-center shrink-0 mt-1">
                  <User className="w-5 h-5 text-secondary-foreground" />
                </div>
              )}
            </div>
          ))
        )}
        
        {error && (
          <div className="p-3 rounded bg-destructive/10 border border-destructive/20 text-destructive text-sm text-center">
            {error}
          </div>
        )}
      </div>

      {/* Input Area */}
      <div className="fixed bottom-0 md:bottom-0 left-0 md:left-64 right-0 bg-background/80 backdrop-blur-md border-t border-border p-4">
        <form onSubmit={handleSubmit} className="max-w-4xl mx-auto relative flex items-center">
          <Input 
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask a question about the selected documents..."
            className="w-full pr-12 bg-card border-border shadow-sm h-12 text-base rounded-xl focus-visible:ring-primary"
            disabled={isLoading}
          />
          <Button 
            type="submit" 
            size="icon" 
            disabled={!input.trim() || isLoading}
            className="absolute right-1.5 h-9 w-9 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground transition-all"
          >
            <Send className="w-4 h-4" />
          </Button>
        </form>
        <div className="text-center text-[10px] text-muted-foreground mt-2 max-w-4xl mx-auto">
          AI can make mistakes. Check important information against the original documents.
        </div>
      </div>
    </div>
  );
}