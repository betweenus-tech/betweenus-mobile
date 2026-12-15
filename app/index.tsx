import { useAppearance } from "../src/appearance/AppearanceProvider";
import React, { useState } from "react";
import { PageStack } from "../src/navigation/PageStack";
import AuthGate from "../src/AuthGate";
import SharedHome from "../src/SharedHome";
import LedgerHome from "../src/offline/LedgerHome";

function Account({
  token,
  identity,
  email,
  signOut,
}: {
  token: string;
  identity: string;
  email: string;
  signOut: () => Promise<void>;
}) {
  const { bindAccount } = useAppearance();
  const access = React.useRef(token);
  access.current = token;
  React.useEffect(
    () => bindAccount(() => access.current),
    [bindAccount, identity],
  );
  const [shared, setShared] = useState(false);
  return (
    <PageStack key={shared ? "requests" : "ledger"}>
      {shared ? (
        <SharedHome
          accessToken={token}
          ownerIdentity={identity}
          signOut={signOut}
          onBack={() => setShared(false)}
        />
      ) : (
        <LedgerHome
          identity={identity}
          token={token}
          email={email}
          signOut={signOut}
          openRequests={() => setShared(true)}
        />
      )}
    </PageStack>
  );
}
export default function Home() {
  return (
    <AuthGate>
      {(token, signOut, identity, email) => (
        <Account
          key={identity}
          token={token}
          signOut={signOut}
          identity={identity}
          email={email}
        />
      )}
    </AuthGate>
  );
}
