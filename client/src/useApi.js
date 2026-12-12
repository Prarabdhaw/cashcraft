import { useEffect, useState } from 'react';
import { api } from './api.js';

export function useApi(path, version = 0) {
  const [state, setState] = useState({ data: null, error: '', loading: true });
  useEffect(() => {
    let live = true;
    setState((s) => ({ ...s, loading: true, error: '' }));
    api(path).then(
      (data) => live && setState({ data, error: '', loading: false }),
      (e) => live && setState({ data: null, error: e.message, loading: false }),
    );
    return () => { live = false; };
  }, [path, version]);
  return state;
}
