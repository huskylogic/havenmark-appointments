import Nav from "@/components/nav";
import Wordmark from "@/components/wordmark";
import { homeScreen } from "@/lib/home-screen";
import { getSession } from "@/lib/session";
import { signOut } from "./actions";

export const metadata = homeScreen;

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { email, page, isDemo } = await getSession();
  return (
    <div className="app">
      <aside className="rail">
        <div className="brand"><Wordmark size={30} /></div>
        <Nav />
        <div className="foot">
          <div><strong>{page.title}</strong>{email} {isDemo && <span className="demo">Demo</span>}</div>
          <form action={signOut}><button className="btn ghost">Sign out</button></form>
        </div>
      </aside>
      <main>{children}</main>
    </div>
  );
}
