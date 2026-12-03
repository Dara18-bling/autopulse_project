import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Pencil, Plus, Power, RefreshCw, Search, Trash2, UploadCloud, X } from 'lucide-react';
import { serviceTypesApi } from '../api/autopulse';
import { extractApiError } from '../api/client';
import { StatusBadge } from '../components/StatusBadge';
import { TablePagination, TABLE_PAGE_SIZE } from '../components/TablePagination';
import { confirmAction } from '../utils/confirmAction';
import { useAuth } from '../context/AuthContext';
import { ServiceType } from '../types';
import { BUILT_IN_SERVICE_IMAGES, resolveServiceImage, SERVICE_IMAGE_FALLBACK, SERVICE_IMAGE_MAX_BYTES } from '../utils/serviceImages';

type ServicePayload = {
  serviceName: string;
  description?: string;
  estimatedDuration: number;
  basePrice: number;
  recommendedIntervalKm?: number | null;
  recommendedIntervalMonths?: number | null;
  imageType?: 'built_in' | 'custom';
  imagePath?: string;
};
type ImageChoice = { type: 'built_in'; id: string } | { type: 'custom'; file: File; preview: string };

export const ServiceTypesPage: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const isManager = user?.role === 'WORKSHOP_MANAGER';
  const [services, setServices] = useState<ServiceType[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [editing, setEditing] = useState<ServiceType | null>(null);
  const [createKey, setCreateKey] = useState(0);
  const [serviceSearch, setServiceSearch] = useState('');
  const [page, setPage] = useState(1);

  const loadData = async () => {
    setLoading(true);
    try {
      const res = isManager
        ? await serviceTypesApi.listManager({ includeInactive: true, limit: 100 })
        : await serviceTypesApi.list({ limit: 100 });
      setServices(res.data);
      setError('');
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void loadData(); }, [isManager]);

  const searchText = serviceSearch.trim().toLowerCase();
  const visibleServices = services.filter((service) =>
    [service.serviceName, service.description, service.estimatedDuration, service.basePrice, service.isActive ? 'active' : 'inactive']
      .some((value) => String(value ?? '').toLowerCase().includes(searchText)),
  );
  const pageServices = visibleServices.slice((page - 1) * TABLE_PAGE_SIZE, page * TABLE_PAGE_SIZE);
  useEffect(() => { setPage(1); }, [serviceSearch]);
  useEffect(() => {
    const lastPage = Math.max(1, Math.ceil(visibleServices.length / TABLE_PAGE_SIZE));
    if (page > lastPage) setPage(lastPage);
  }, [page, visibleServices.length]);

  const createService = async (payload: ServicePayload, file?: File) => {
    if (!confirmAction(`create the ${payload.serviceName} service type`)) return;
    await serviceTypesApi.create(payload, file);
    setMessage('Service type created.');
    setIsCreating(false);
    setCreateKey((key) => key + 1);
    await loadData();
  };

  const updateService = async (payload: ServicePayload, file?: File) => {
    if (!editing) return;
    if (!confirmAction(`save changes to ${editing.serviceName}`)) return;
    await serviceTypesApi.update(editing.serviceTypeId, payload, file);
    setMessage(`Updated ${payload.serviceName}.`);
    setEditing(null);
    await loadData();
  };

  const toggleActive = async (service: ServiceType) => {
    if (!confirmAction(`${service.isActive ? 'deactivate' : 'activate'} the ${service.serviceName} service`)) return;
    setError(''); setMessage('');
    try {
      await serviceTypesApi.update(service.serviceTypeId, { isActive: !service.isActive });
      setMessage(`${service.serviceName} ${service.isActive ? 'deactivated' : 'activated'}.`);
      await loadData();
    } catch (err) { setError(extractApiError(err)); }
  };

  const handleDelete = async (service: ServiceType) => {
    if (!window.confirm(`Delete service type "${service.serviceName}"?`)) return;
    setError(''); setMessage('');
    try {
      await serviceTypesApi.remove(service.serviceTypeId);
      setMessage(`Deleted ${service.serviceName}.`);
      await loadData();
    } catch (err) { setError(extractApiError(err)); }
  };

  return <div>
    <div className="page-header"><div>
      <h2>{isManager ? 'Service Type Management' : 'Available Services'}</h2>
      <p className="page-subtitle">Workshop service catalog, pricing, durations, and recommended maintenance intervals</p>
    </div>{isManager && <button type="button" className="btn btn-primary" onClick={() => setIsCreating(true)}><Plus size={16} /> Add Service Type</button>}</div>
    {error && <div className="alert alert-error">{error}</div>}
    {message && <div className="alert alert-success">{message}</div>}

    <section className="card">
      <h3 className="card-title">{isManager ? 'Service Catalog' : 'Available Services'}</h3>
      {isManager && <div className="service-record-search-bar">
        <label className="reservation-search">
          <Search size={16} aria-hidden="true" />
          <input type="search" value={serviceSearch} onChange={(event) => setServiceSearch(event.target.value)} placeholder="Search services" aria-label="Search services" />
        </label>
        <button type="button" className="btn btn-secondary vehicle-refresh-button" onClick={() => void loadData()} disabled={loading} aria-label="Refresh services" title="Refresh services"><RefreshCw size={16} aria-hidden="true" /></button>
      </div>}
      {loading ? <p>Loading services...</p> : !isManager ? (
        services.length === 0 ? <p>No services are available right now.</p> :
        <div className="service-catalog-grid">{services.map((service) => <article className="customer-service-card" key={service.serviceTypeId}>
          <img className="service-card-art" src={resolveServiceImage(service.imagePath, service.serviceName)} alt={`${service.serviceName} illustration`} loading="lazy" decoding="async" onError={(event) => { event.currentTarget.onerror = null; event.currentTarget.src = SERVICE_IMAGE_FALLBACK; }} />
          <div className="customer-service-card__body"><h4>{service.serviceName}</h4>
            {service.description && <p className="customer-service-card__description">{service.description}</p>}
            <div className="customer-service-card__details"><span>{service.estimatedDuration} min</span><strong>₱{Number(service.basePrice).toLocaleString()}</strong></div>
            {(service.recommendedIntervalKm || service.recommendedIntervalMonths) && <p className="customer-service-card__interval">Recommended: {[service.recommendedIntervalKm ? `${service.recommendedIntervalKm.toLocaleString()} km` : '', service.recommendedIntervalMonths ? `${service.recommendedIntervalMonths} months` : ''].filter(Boolean).join(' / ')}</p>}
            <button type="button" className="btn btn-primary" onClick={() => navigate('/reservations', { state: { serviceTypeId: service.serviceTypeId } })}>Reserve this service</button>
          </div>
        </article>)}</div>
      ) : visibleServices.length === 0 ? <p>{services.length === 0 ? 'No service types found.' : 'No services match your search.'}</p> : <div className="table-wrap service-table-wrap"><table className="service-management-table">
        <thead><tr><th>Service</th><th>Description</th><th>Estimated Duration</th><th>Base Price</th><th>Recommended Interval</th><th>Status</th><th>Action</th></tr></thead>
        <tbody>{pageServices.map((service) => <tr key={service.serviceTypeId}>
          <td><div className="service-table-name"><img src={resolveServiceImage(service.imagePath, service.serviceName)} alt="" loading="lazy" onError={(event) => { event.currentTarget.onerror = null; event.currentTarget.src = SERVICE_IMAGE_FALLBACK; }} /><strong>{service.serviceName}</strong></div></td>
          <td className="service-description-cell">{service.description || '—'}</td>
          <td className="service-number-cell">{service.estimatedDuration} min</td>
          <td className="service-number-cell">₱{Number(service.basePrice).toLocaleString()}</td>
          <td className="service-number-cell">{[service.recommendedIntervalKm ? `${service.recommendedIntervalKm.toLocaleString()} km` : '', service.recommendedIntervalMonths ? `${service.recommendedIntervalMonths} mos` : ''].filter(Boolean).join(' / ') || '—'}</td>
          <td className="service-status-cell"><StatusBadge status={service.isActive ? 'ACTIVE' : 'DISABLED'} /></td>
          <td><div className="service-action-buttons">
            <button type="button" className="btn btn-secondary btn-sm service-icon-button" onClick={() => setEditing(service)} aria-label={`Edit ${service.serviceName}`} title="Edit service"><Pencil size={15} /></button>
            <button type="button" className="btn btn-secondary btn-sm service-icon-button" onClick={() => void toggleActive(service)} aria-label={`${service.isActive ? 'Deactivate' : 'Activate'} ${service.serviceName}`} title={service.isActive ? 'Deactivate service' : 'Activate service'}><Power size={15} /></button>
            <button type="button" className="btn btn-danger btn-sm service-icon-button" onClick={() => void handleDelete(service)} aria-label={`Delete ${service.serviceName}`} title="Delete service"><Trash2 size={15} /></button>
          </div></td>
        </tr>)}{services.length === 0 && <tr><td colSpan={7}>No service types found.</td></tr>}</tbody>
      </table></div>}
      {isManager && <TablePagination page={page} totalItems={visibleServices.length} onPageChange={setPage} disabled={loading} />}
    </section>

    {isCreating && <div className="modal-backdrop service-editor-backdrop" onClick={() => setIsCreating(false)}>
      <section className="modal-panel service-edit-modal" role="dialog" aria-modal="true" aria-labelledby="create-service-title" onClick={(event) => event.stopPropagation()}>
        <div className="service-editor-heading"><h3 id="create-service-title">Add Service Type</h3><button type="button" className="btn btn-secondary btn-sm" aria-label="Close add service" onClick={() => setIsCreating(false)}><X size={16} /></button></div>
        <ServiceEditor key={createKey} onSave={createService} onCancel={() => setIsCreating(false)} />
      </section>
    </div>}

    {editing && <div className="modal-backdrop service-editor-backdrop" onClick={() => setEditing(null)}>
      <section className="modal-panel service-edit-modal" role="dialog" aria-modal="true" aria-labelledby="edit-service-title" onClick={(event) => event.stopPropagation()}>
        <div className="service-editor-heading"><h3 id="edit-service-title">Edit Service Type</h3><button type="button" className="btn btn-secondary btn-sm" aria-label="Close edit service" onClick={() => setEditing(null)}><X size={16} /></button></div>
        <ServiceEditor key={editing.serviceTypeId} service={editing} onSave={updateService} onCancel={() => setEditing(null)} />
      </section>
    </div>}
  </div>;
};

function ServiceEditor({ service, onSave, onCancel }: { service?: ServiceType; onSave: (payload: ServicePayload, file?: File) => Promise<void>; onCancel: () => void }) {
  const [serviceName, setServiceName] = useState(service?.serviceName ?? '');
  const [description, setDescription] = useState(service?.description ?? '');
  const [estimatedDuration, setEstimatedDuration] = useState(service ? String(service.estimatedDuration) : '');
  const [basePrice, setBasePrice] = useState(service ? String(service.basePrice) : '');
  const [intervalKm, setIntervalKm] = useState(service?.recommendedIntervalKm ? String(service.recommendedIntervalKm) : '');
  const [intervalMonths, setIntervalMonths] = useState(service?.recommendedIntervalMonths ? String(service.recommendedIntervalMonths) : '');
  const [imageChoice, setImageChoice] = useState<ImageChoice | null>(null);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const fieldPrefix = service ? `service-edit-${service.serviceTypeId}` : 'service-create';
  const currentImage = imageChoice?.type === 'custom' ? imageChoice.preview : imageChoice?.type === 'built_in' ? resolveServiceImage(imageChoice.id) : resolveServiceImage(service?.imagePath, service?.serviceName);

  useEffect(() => () => { if (imageChoice?.type === 'custom') URL.revokeObjectURL(imageChoice.preview); }, [imageChoice]);

  const selectFile = (file?: File) => {
    setFormError('');
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setFormError('Choose a JPG, JPEG, PNG, or WebP image.');
      if (fileInput.current) fileInput.current.value = '';
      return;
    }
    if (file.size > SERVICE_IMAGE_MAX_BYTES) {
      setFormError('Service images must be 5 MB or smaller.');
      if (fileInput.current) fileInput.current.value = '';
      return;
    }
    setImageChoice({ type: 'custom', file, preview: URL.createObjectURL(file) });
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault(); setFormError('');
    const duration = Number(estimatedDuration);
    const price = Number(basePrice);
    if (!serviceName.trim()) return setFormError('Service name is required.');
    if (!Number.isInteger(duration) || duration < 1) return setFormError('Estimated duration must be at least 1 whole minute.');
    if (!Number.isFinite(price) || price < 0) return setFormError('Base price cannot be negative.');
    if (intervalKm && (!Number.isInteger(Number(intervalKm)) || Number(intervalKm) < 1)) return setFormError('Maintenance interval must be a positive whole number of kilometers.');
    if (intervalMonths && (!Number.isInteger(Number(intervalMonths)) || Number(intervalMonths) < 1)) return setFormError('Maintenance interval must be a positive whole number of months.');
    const payload: ServicePayload = {
      serviceName: serviceName.trim(), description: description.trim(),
      estimatedDuration: duration, basePrice: price,
      recommendedIntervalKm: intervalKm ? Number(intervalKm) : service ? null : undefined,
      recommendedIntervalMonths: intervalMonths ? Number(intervalMonths) : service ? null : undefined,
      ...(imageChoice?.type === 'built_in' ? { imageType: 'built_in' as const, imagePath: imageChoice.id } : {}),
      ...(imageChoice?.type === 'custom' ? { imageType: 'custom' as const } : {}),
    };
    setSaving(true);
    try { await onSave(payload, imageChoice?.type === 'custom' ? imageChoice.file : undefined); }
    catch (err) { setFormError(extractApiError(err)); }
    finally { setSaving(false); }
  };

  const reset = () => {
    setServiceName(''); setDescription(''); setEstimatedDuration(''); setBasePrice('');
    setIntervalKm(''); setIntervalMonths(''); setImageChoice(null); setFormError('');
    if (fileInput.current) fileInput.current.value = '';
    onCancel();
  };

  return <form onSubmit={submit} className="service-editor-form">
    {formError && <div className="alert alert-error" role="alert">{formError}</div>}
    <div className="form-grid">
      <div className="form-group"><label htmlFor={`${fieldPrefix}-name`}>Service Name</label><input id={`${fieldPrefix}-name`} required maxLength={100} value={serviceName} onChange={(event) => setServiceName(event.target.value)} /></div>
      <div className="form-group"><label htmlFor={`${fieldPrefix}-duration`}>Estimated Duration (minutes)</label><input id={`${fieldPrefix}-duration`} required type="number" min={1} step={1} value={estimatedDuration} onChange={(event) => setEstimatedDuration(event.target.value)} /></div>
      <div className="form-group"><label htmlFor={`${fieldPrefix}-price`}>Base Price (₱)</label><input id={`${fieldPrefix}-price`} required type="number" min={0} step="0.01" value={basePrice} onChange={(event) => setBasePrice(event.target.value)} /></div>
      <div className="form-group"><label htmlFor={`${fieldPrefix}-interval-km`}>Maintenance Interval (km)</label><input id={`${fieldPrefix}-interval-km`} type="number" min={1} step={1} value={intervalKm} onChange={(event) => setIntervalKm(event.target.value)} /></div>
      <div className="form-group"><label htmlFor={`${fieldPrefix}-interval-months`}>Maintenance Interval (months)</label><input id={`${fieldPrefix}-interval-months`} type="number" min={1} step={1} value={intervalMonths} onChange={(event) => setIntervalMonths(event.target.value)} /></div>
      <div className="form-group service-description-field"><label htmlFor={`${fieldPrefix}-description`}>Service Description</label><textarea id={`${fieldPrefix}-description`} rows={3} maxLength={2000} value={description} onChange={(event) => setDescription(event.target.value)} /></div>
    </div>
    <fieldset className="service-image-picker"><legend>{service ? 'Current Service Image · Change image' : 'Service Image Selection'}</legend>
      <div className="service-image-preview"><img src={currentImage} alt={`${serviceName || 'Selected service'} image preview`} onError={(event) => { event.currentTarget.onerror = null; event.currentTarget.src = SERVICE_IMAGE_FALLBACK; }} /><span>{imageChoice?.type === 'custom' ? imageChoice.file.name : imageChoice?.type === 'built_in' ? BUILT_IN_SERVICE_IMAGES.find((image) => image.id === imageChoice.id)?.label : service?.imageType === 'custom' ? 'Current uploaded image' : service?.imagePath ? BUILT_IN_SERVICE_IMAGES.find((image) => image.id === service.imagePath)?.label : 'No image selected'}</span></div>
      <div className="service-image-gallery">{BUILT_IN_SERVICE_IMAGES.map((image) => { const selected = imageChoice?.type === 'built_in' ? imageChoice.id === image.id : !imageChoice && service?.imageType === 'built_in' && service.imagePath === image.id; return <button type="button" key={image.id} className={`service-image-option${selected ? ' selected' : ''}`} aria-pressed={Boolean(selected)} onClick={() => { setFormError(''); setImageChoice({ type: 'built_in', id: image.id }); if (fileInput.current) fileInput.current.value = ''; }}><img src={image.src} alt="" loading="lazy" /><span>{image.label}</span></button>; })}</div>
      <div className="service-upload-row"><input ref={fileInput} type="file" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" onChange={(event) => selectFile(event.target.files?.[0])} aria-label="Upload your own service image" /><button type="button" className="btn btn-secondary btn-sm" onClick={() => fileInput.current?.click()}><UploadCloud size={15} /> Upload Your Own Photo</button>{imageChoice?.type === 'custom' && <button type="button" className="btn btn-secondary btn-sm" onClick={() => { setImageChoice(null); if (fileInput.current) fileInput.current.value = ''; }}>Remove selected upload</button>}</div>
      <small>JPG, JPEG, PNG, or WebP. Maximum size 5 MB. The file uploads only when you save.</small>
    </fieldset>
    <div className="service-editor-actions"><button type="submit" className="btn btn-primary" disabled={saving}>{saving ? 'Saving...' : service ? 'Save Changes' : 'Save Service'}</button><button type="button" className="btn btn-secondary" onClick={reset} disabled={saving}>Cancel</button></div>
  </form>;
}
