import firestore from '@react-native-firebase/firestore';
import { useEffect, useState } from 'react';

export function useBlocks(uid: string) {
  const [retry, setRetry] = useState(0);
  const [state, setState] = useState<{ owner: string; ids?: string[]; failed?: boolean }>();
  useEffect(() => {
    let active = true;
    const stop = firestore()
      .doc(`users/${uid}/private/blocks`)
      .onSnapshot(
        (snapshot) => {
          const ids = snapshot.data()?.uids;
          if (active) setState({ owner: uid, ids: Array.isArray(ids) ? ids : [] });
        },
        () => {
          if (active) setState({ owner: uid, failed: true });
        },
      );
    return () => {
      active = false;
      stop();
    };
  }, [uid, retry]);
  return {
    ...(state?.owner === uid ? state : {}),
    reload: () => {
      setState(undefined);
      setRetry((n) => n + 1);
    },
  };
}
