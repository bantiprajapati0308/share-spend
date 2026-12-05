import { useEffect, useState } from 'react';
import { Button, Form } from 'react-bootstrap';
import { ArrowLeft, Sliders } from 'react-bootstrap-icons';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import { settingsApi } from '../../services/api/categoriesApi';
import styles from '../../components/security/Security.module.scss';

const DEFAULT_PREFERENCES = { language: 'English', tone: 'professional' };

function ResponsePreferences() {
  const navigate = useNavigate();
  const [preferences, setPreferences] = useState(DEFAULT_PREFERENCES);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    let cancelled = false;
    settingsApi.getResponsePreferences().then((result) => {
      if (cancelled) return;
      if (!result.success) {
        setLoadError(result.error || 'Could not load response preferences.');
        return;
      }
      setPreferences({ ...DEFAULT_PREFERENCES, ...result.data });
    }).catch((error) => {
      if (!cancelled) setLoadError(error.message || 'Could not load response preferences.');
    }).finally(() => {
      if (!cancelled) setIsLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, []);

  const savePreferences = async () => {
    setIsSaving(true);
    try {
      const result = await settingsApi.saveResponsePreferences(preferences);
      if (!result.success) {
        toast.error(result.error || 'Could not save response preferences.');
        return;
      }
      toast.success('Response preferences saved.');
    } catch (error) {
      toast.error(error.message || 'Could not save response preferences.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <main className={styles.pageShell}>
      <div className={styles.settingsWrap}>
        <div className="d-flex align-items-center gap-3 mb-3">
          <button type="button" className="btn btn-light rounded-circle" onClick={() => navigate(-1)} aria-label="Back">
            <ArrowLeft size={20} />
          </button>
          <div>
            <h1 className="h4 fw-bold mb-0">AI Response Preferences</h1>
            <p className="text-muted small mb-0">Choose how AI writes transaction names and notes.</p>
          </div>
        </div>

        <section className={`${styles.card} p-3 p-md-4`}>
          {isLoading ? (
            <p className="text-muted mb-0">Loading preferences…</p>
          ) : loadError ? (
            <div className="alert alert-danger mb-0" role="alert">{loadError}</div>
          ) : (
            <>
              <div className={`${styles.optionRow} mb-3`}>
                <span>
                  <span className="fw-bold d-block">Response language</span>
                  <span className="small text-muted">Transaction names and notes will use this language.</span>
                </span>
                <Form.Select
                  className="w-auto"
                  value={preferences.language}
                  disabled={isSaving}
                  onChange={(event) => setPreferences((current) => ({ ...current, language: event.target.value }))}
                  aria-label="AI response language"
                >
                  <option value="English">English</option>
                  <option value="Hindi">Hindi</option>
                </Form.Select>
              </div>

              <div className={`${styles.optionRow} mb-3`}>
                <span>
                  <span className="fw-bold d-block">Response tone</span>
                  <span className="small text-muted">Professional notes are detailed; casual notes are brief.</span>
                </span>
                <Form.Select
                  className="w-auto"
                  value={preferences.tone}
                  disabled={isSaving}
                  onChange={(event) => setPreferences((current) => ({ ...current, tone: event.target.value }))}
                  aria-label="AI response tone"
                >
                  <option value="professional">Professional</option>
                  <option value="casual">Casual</option>
                </Form.Select>
              </div>

              <div className="d-flex justify-content-end">
                <Button type="button" onClick={savePreferences} disabled={isSaving}>
                  <Sliders className="me-2" />
                  {isSaving ? 'Saving…' : 'Save preferences'}
                </Button>
              </div>
            </>
          )}
        </section>
      </div>
    </main>
  );
}

export default ResponsePreferences;
