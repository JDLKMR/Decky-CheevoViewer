import { ButtonItem, PanelSection, PanelSectionRow, TextField } from "@decky/ui";
import { useState } from "react";
import { login } from "../api";
import { openExternal } from "../util";
import { ErrorBox, Loading, Note } from "./ui";

export function LoginForm({ initialUsername, onDone }: { initialUsername: string; onDone: (username: string) => void }) {
  const [username, setUsername] = useState(initialUsername);
  const [apiKey, setApiKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await login(username, apiKey);
      if (r.ok) onDone(r.username);
      else setError(r.error);
    } catch (e) {
      setError(`Something went wrong: ${String(e)}`);
    }
    setBusy(false);
  };

  return (
    <PanelSection title="Log In">
      <Note>Enter your RetroAchievements username and Web API key. Both are stored only on this device.</Note>
      <PanelSectionRow>
        <TextField
          label="Username"
          value={username}
          disabled={busy}
          onChange={(e) => setUsername(e.target.value)}
        />
      </PanelSectionRow>
      <PanelSectionRow>
        <TextField
          label="API Key"
          value={apiKey}
          bIsPassword
          disabled={busy}
          onChange={(e) => setApiKey(e.target.value)}
        />
      </PanelSectionRow>
      {busy && <Loading label="Checking your details…" />}
      {error && <ErrorBox error={error} />}
      <PanelSectionRow>
        <ButtonItem layout="below" disabled={busy || !username.trim() || !apiKey.trim()} onClick={submit}>
          Log In
        </ButtonItem>
      </PanelSectionRow>
      <PanelSectionRow>
        <ButtonItem layout="below" onClick={() => openExternal("https://retroachievements.org/settings")}>
          Find My API Key
        </ButtonItem>
      </PanelSectionRow>
      <Note>Your key is listed under Keys on your RetroAchievements settings page.</Note>
    </PanelSection>
  );
}
