import Alert from '@mui/material/Alert';
import Snackbar from '@mui/material/Snackbar';
import { useSyncExternalStore } from 'react';
import { errorToastStore } from './errorToastStore';

/** Fixed top-right MUI Snackbar for request / validation errors. */
export function ErrorToastHost() {
  const { message } = useSyncExternalStore(
    errorToastStore.subscribe,
    errorToastStore.getSnapshot
  );

  return (
    <Snackbar
      open={Boolean(message)}
      anchorOrigin={{ vertical: 'top', horizontal: 'right' }}
      autoHideDuration={8000}
      onClose={(_, reason) => {
        if (reason === 'clickaway') return;
        errorToastStore.dismiss();
      }}
    >
      <Alert
        severity="error"
        variant="filled"
        onClose={() => errorToastStore.dismiss()}
        sx={{ width: '100%', maxWidth: 420, borderRadius: '10px' }}
      >
        {message}
      </Alert>
    </Snackbar>
  );
}
