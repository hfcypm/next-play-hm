import { LoginForm } from "@/views/auth-forms";

export const dynamic = "force-dynamic";

/** 登录页（对应鸿蒙 WanLogin，路由名 WanLogin） */
export default function LoginPage() {
  return <LoginForm />;
}
