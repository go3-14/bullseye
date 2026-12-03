import { CreateSessionForm, JoinSessionForm } from "@/components/HomeForms";

export default function Home() {
  return (
    <>
      <h1>Cricket Challenge</h1>
      <p className="muted">Pick a cricketer nobody else has. Guess their international career runs or wickets. Closest wins.</p>
      <CreateSessionForm />
      <JoinSessionForm />
    </>
  );
}
