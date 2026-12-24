import PasswordForm from "./PasswordForm";

export const metadata = { title: "비밀번호 바꾸기 · 돈작가 스튜디오" };

export default function Page() {
  return (
    <main className="page narrow">
      <PasswordForm />
    </main>
  );
}
