import { Link } from "wouter";
import { ArrowRight, CheckCircle2, Zap, BarChart3, Users } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function Landing() {
  return (
    <div className="min-h-screen bg-background flex flex-col">
      {/* Header */}
      <header className="h-16 border-b border-border bg-card/50 backdrop-blur-sm sticky top-0 z-50">
        <div className="container mx-auto h-full flex items-center justify-between px-4">
          <div className="flex items-center gap-2 font-bold text-xl tracking-tight text-primary">
            <div className="w-8 h-8 bg-primary rounded-lg flex items-center justify-center">
              <span className="text-primary-foreground font-black text-lg">R</span>
            </div>
            RecruitRank
          </div>
          <div className="flex items-center gap-4">
            <Link href="/sign-in">
              <Button variant="ghost">Sign In</Button>
            </Link>
            <Link href="/sign-up">
              <Button>Get Started</Button>
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero Section */}
        <section className="py-20 md:py-32 px-4">
          <div className="container mx-auto text-center max-w-4xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 text-primary text-sm font-medium mb-8">
              <Zap className="w-4 h-4" />
              <span>AI-Powered CV Screening</span>
            </div>
            <h1 className="text-5xl md:text-7xl font-extrabold tracking-tight text-foreground mb-6 leading-tight">
              Stop reading CVs.<br />Start <span className="text-primary">hiring</span>.
            </h1>
            <p className="text-lg md:text-xl text-muted-foreground mb-10 max-w-2xl mx-auto">
              RecruitRank AI analyzes, scores, and ranks candidates against your job descriptions in seconds. 
              Get data-driven insights and find your perfect match without the manual review.
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
              <Link href="/sign-up">
                <Button size="lg" className="text-base px-8 h-14 rounded-full w-full sm:w-auto">
                  Start Free Trial <ArrowRight className="ml-2 w-5 h-5" />
                </Button>
              </Link>
              <Link href="/sign-in">
                <Button size="lg" variant="outline" className="text-base px-8 h-14 rounded-full w-full sm:w-auto">
                  View Demo Dashboard
                </Button>
              </Link>
            </div>
          </div>
        </section>

        {/* Features Section */}
        <section className="py-20 bg-muted/50 px-4">
          <div className="container mx-auto max-w-6xl">
            <div className="text-center mb-16">
              <h2 className="text-3xl font-bold mb-4">Precision screening at scale</h2>
              <p className="text-muted-foreground text-lg max-w-2xl mx-auto">Built for hiring managers and recruiters who demand speed and accuracy.</p>
            </div>

            <div className="grid md:grid-cols-3 gap-8">
              <div className="bg-card p-8 rounded-2xl border border-border shadow-sm">
                <div className="w-12 h-12 bg-primary/10 text-primary rounded-xl flex items-center justify-center mb-6">
                  <BarChart3 className="w-6 h-6" />
                </div>
                <h3 className="text-xl font-bold mb-3">Intelligent Matching</h3>
                <p className="text-muted-foreground">Our AI evaluates CVs against your specific job requirements, generating a 0-100 match score based on skills and experience.</p>
              </div>
              <div className="bg-card p-8 rounded-2xl border border-border shadow-sm">
                <div className="w-12 h-12 bg-primary/10 text-primary rounded-xl flex items-center justify-center mb-6">
                  <Zap className="w-6 h-6" />
                </div>
                <h3 className="text-xl font-bold mb-3">Instant Analysis</h3>
                <p className="text-muted-foreground">Upload hundreds of CVs at once. Get instant breakdowns of strengths, weaknesses, and missing critical skills.</p>
              </div>
              <div className="bg-card p-8 rounded-2xl border border-border shadow-sm">
                <div className="w-12 h-12 bg-primary/10 text-primary rounded-xl flex items-center justify-center mb-6">
                  <Users className="w-6 h-6" />
                </div>
                <h3 className="text-xl font-bold mb-3">Interview Prep</h3>
                <p className="text-muted-foreground">Automatically generated, custom interview questions tailored to probe each candidate's specific weaknesses and gaps.</p>
              </div>
            </div>
          </div>
        </section>

        {/* Pricing Section */}
        <section className="py-20 px-4">
          <div className="container mx-auto max-w-5xl">
            <div className="text-center mb-16">
              <h2 className="text-3xl font-bold mb-4">Simple, transparent pricing</h2>
              <p className="text-muted-foreground text-lg max-w-2xl mx-auto">Choose the plan that fits your hiring volume.</p>
            </div>

            <div className="grid md:grid-cols-3 gap-8 items-center">
              {/* Free Tier */}
              <div className="bg-card p-8 rounded-2xl border border-border shadow-sm">
                <h3 className="text-xl font-bold mb-2">Starter</h3>
                <div className="text-3xl font-extrabold mb-6">$0<span className="text-lg text-muted-foreground font-normal">/mo</span></div>
                <ul className="space-y-4 mb-8">
                  <li className="flex items-center gap-3 text-muted-foreground"><CheckCircle2 className="w-5 h-5 text-primary" /> 50 CV analyses/mo</li>
                  <li className="flex items-center gap-3 text-muted-foreground"><CheckCircle2 className="w-5 h-5 text-primary" /> Up to 3 active jobs</li>
                  <li className="flex items-center gap-3 text-muted-foreground"><CheckCircle2 className="w-5 h-5 text-primary" /> Basic match scoring</li>
                </ul>
                <Link href="/sign-up">
                  <Button variant="outline" className="w-full">Get Started</Button>
                </Link>
              </div>

              {/* Pro Tier */}
              <div className="bg-primary text-primary-foreground p-8 rounded-2xl border border-primary shadow-xl relative scale-105">
                <div className="absolute top-0 right-1/2 translate-x-1/2 -translate-y-1/2 bg-primary-foreground text-primary px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider">
                  Most Popular
                </div>
                <h3 className="text-xl font-bold mb-2">Pro</h3>
                <div className="text-3xl font-extrabold mb-6">$99<span className="text-lg opacity-80 font-normal">/mo</span></div>
                <ul className="space-y-4 mb-8">
                  <li className="flex items-center gap-3"><CheckCircle2 className="w-5 h-5" /> 1,000 CV analyses/mo</li>
                  <li className="flex items-center gap-3"><CheckCircle2 className="w-5 h-5" /> Unlimited active jobs</li>
                  <li className="flex items-center gap-3"><CheckCircle2 className="w-5 h-5" /> Advanced AI insights</li>
                  <li className="flex items-center gap-3"><CheckCircle2 className="w-5 h-5" /> Custom interview questions</li>
                </ul>
                <Link href="/sign-up">
                  <Button variant="secondary" className="w-full font-bold">Start Free Trial</Button>
                </Link>
              </div>

              {/* Agency Tier */}
              <div className="bg-card p-8 rounded-2xl border border-border shadow-sm">
                <h3 className="text-xl font-bold mb-2">Agency</h3>
                <div className="text-3xl font-extrabold mb-6">$299<span className="text-lg text-muted-foreground font-normal">/mo</span></div>
                <ul className="space-y-4 mb-8">
                  <li className="flex items-center gap-3 text-muted-foreground"><CheckCircle2 className="w-5 h-5 text-primary" /> 10,000 CV analyses/mo</li>
                  <li className="flex items-center gap-3 text-muted-foreground"><CheckCircle2 className="w-5 h-5 text-primary" /> Priority processing</li>
                  <li className="flex items-center gap-3 text-muted-foreground"><CheckCircle2 className="w-5 h-5 text-primary" /> API Access</li>
                  <li className="flex items-center gap-3 text-muted-foreground"><CheckCircle2 className="w-5 h-5 text-primary" /> Dedicated support</li>
                </ul>
                <Link href="/sign-up">
                  <Button variant="outline" className="w-full">Contact Sales</Button>
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-border py-8 text-center text-muted-foreground">
        <p>© {new Date().getFullYear()} RecruitRank AI. All rights reserved.</p>
      </footer>
    </div>
  );
}
