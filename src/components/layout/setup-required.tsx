import { AlertTriangle } from 'lucide-react';
import { Card } from '@/components/ui/card';

export function SetupRequiredCard({ title = 'Supabase Configuration Required' }: { title?: string }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#080B0A] p-6">
      <Card className="max-w-xl border-[#F5B942]/40 bg-[#161E19] p-7">
        <div className="mb-4 flex items-center gap-3 text-[#F5B942]">
          <AlertTriangle className="h-6 w-6 shrink-0" />
          <h1 className="text-lg font-bold">{title}</h1>
        </div>
        <p className="mb-4 text-sm leading-relaxed text-[#929B94]">
          BEAST MODE never uses mock data or fake authentication. To connect your live database,
          auth, and push notification scheduler:
        </p>
        <ol className="list-decimal space-y-2 pl-5 text-sm text-[#F5F7F5]">
          <li>
            Copy <code className="rounded bg-[#111713] px-1.5 py-0.5 text-[#39FF88]">.env.example</code>{' '}
            to <code className="rounded bg-[#111713] px-1.5 py-0.5 text-[#39FF88]">.env.local</code>.
          </li>
          <li>
            Fill in <code className="text-[#A3FFBF]">NEXT_PUBLIC_SUPABASE_URL</code>,{' '}
            <code className="text-[#A3FFBF]">NEXT_PUBLIC_SUPABASE_ANON_KEY</code>, and{' '}
            <code className="text-[#A3FFBF]">SUPABASE_SERVICE_ROLE_KEY</code>.
          </li>
          <li>
            Generate VAPID keys with{' '}
            <code className="rounded bg-[#111713] px-1.5 py-0.5 text-[#39FF88]">npm run vapid</code>{' '}
            and add them to <code className="text-[#A3FFBF]">.env.local</code>.
          </li>
          <li>
            Apply the SQL migrations in <code className="text-[#A3FFBF]">supabase/migrations/</code>.
          </li>
        </ol>
      </Card>
    </div>
  );
}

