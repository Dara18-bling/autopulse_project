import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import batteryImage from '../assets/services/battery.svg';
import brakesImage from '../assets/services/brakes.svg';
import diagnosticsImage from '../assets/services/diagnostics.svg';
import inspectionImage from '../assets/services/inspection.svg';
import maintenanceImage from '../assets/services/maintenance.svg';
import oilImage from '../assets/services/oil.svg';
import tiresImage from '../assets/services/tires.svg';
import { serviceTypesApi } from '../api/autopulse';
import { extractApiError } from '../api/client';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { ServiceType } from '../types';

export const ServiceTypesPage: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const isManager = user?.role === 'WORKSHOP_MANAGER';
  const [services, setServices] = useState<ServiceType[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const [serviceName, setServiceName] = useState('');
  const [description, setDescription] = useState('');
  const [estimatedDuration, setEstimatedDuration] = useState(60);
  const [basePrice, setBasePrice] = useState(850);
  const [recommendedIntervalKm, setRecommendedIntervalKm] = useState('5000');
  const [recommendedIntervalMonths, setRecommendedIntervalMonths] = useState('6');

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await serviceTypesApi.list({
        includeInactive: isManager,
        limit: 100,
      });
      setServices(res.data);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [isManager]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMessage('');
    try {
      await serviceTypesApi.create({
        serviceName,
        description: description || undefined,
        estimatedDuration: Number(estimatedDuration),
        basePrice: Number(basePrice),
        recommendedIntervalKm: recommendedIntervalKm
          ? Number(recommendedIntervalKm)
          : undefined,
        recommendedIntervalMonths: recommendedIntervalMonths
          ? Number(recommendedIntervalMonths)
          : undefined,
      });
      setServiceName('');
      setDescription('');
      setMessage('Service type created.');
      await loadData();
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const toggleActive = async (svc: ServiceType) => {
    setError('');
    try {
      await serviceTypesApi.update(svc.serviceTypeId, {
        isActive: !svc.isActive,
      });
      setMessage(`Updated ${svc.serviceName}.`);
      await loadData();
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const handleDelete = async (svc: ServiceType) => {
    if (!window.confirm(`Delete service type "${svc.serviceName}"?`)) return;
    setError('');
    try {
      await serviceTypesApi.remove(svc.serviceTypeId);
      setMessage(`Deleted ${svc.serviceName}.`);
      await loadData();
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h2>{isManager ? 'Service Type Management' : 'Available Services'}</h2>
          <p className="page-subtitle">
            Workshop service catalog, pricing, durations, and recommended maintenance intervals
          </p>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {message && <div className="alert alert-success">{message}</div>}

      {isManager && (
        <div className="card">
          <h3 className="card-title">Add Service Type</h3>
          <form onSubmit={handleCreate}>
            <div className="form-grid">
              <div className="form-group">
                <label>Service Name</label>
                <input
                  required
                  value={serviceName}
                  onChange={(e) => setServiceName(e.target.value)}
                  placeholder="Engine Tune-Up"
                />
              </div>
              <div className="form-group">
                <label>Estimated Duration (minutes)</label>
                <input
                  type="number"
                  required
                  min={1}
                  value={estimatedDuration}
                  onChange={(e) => setEstimatedDuration(Number(e.target.value))}
                />
              </div>
              <div className="form-group">
                <label>Base Price (₱)</label>
                <input
                  type="number"
                  required
                  min={0}
                  step="0.01"
                  value={basePrice}
                  onChange={(e) => setBasePrice(Number(e.target.value))}
                />
              </div>
              <div className="form-group">
                <label>Interval (km)</label>
                <input
                  type="number"
                  min={1}
                  value={recommendedIntervalKm}
                  onChange={(e) => setRecommendedIntervalKm(e.target.value)}
                />
              </div>
              <div className="form-group">
                <label>Interval (months)</label>
                <input
                  type="number"
                  min={1}
                  value={recommendedIntervalMonths}
                  onChange={(e) => setRecommendedIntervalMonths(e.target.value)}
                />
              </div>
              <div className="form-group">
                <label>Description</label>
                <input
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Service scope..."
                />
              </div>
            </div>
            <button type="submit" className="btn btn-primary">
              Create Service Type
            </button>
          </form>
        </div>
      )}

      <div className="card">
        <h3 className="card-title">Service Catalog</h3>
        {loading ? (
          <p>Loading services...</p>
        ) : !isManager ? (
          services.length === 0 ? (
            <p>No services are available right now.</p>
          ) : (
            <div className="service-catalog-grid">
              {services.map((service) => {
                const name = service.serviceName.toLowerCase();
                const image = /battery|electrical|alternator/.test(name)
                  ? batteryImage
                  : /brake|rotor|pad/.test(name)
                    ? brakesImage
                    : /wheel|tire|tyre|alignment/.test(name)
                      ? tiresImage
                    : /oil|filter|fluid/.test(name)
                      ? oilImage
                      : /diagnostic|engine/.test(name)
                        ? diagnosticsImage
                        : /maintenance|preventive|periodic/.test(name)
                          ? maintenanceImage
                          : inspectionImage;
                const recommendedIntervals = [
                  service.recommendedIntervalKm
                    ? `${service.recommendedIntervalKm.toLocaleString()} km`
                    : '',
                  service.recommendedIntervalMonths
                    ? `${service.recommendedIntervalMonths} months`
                    : '',
                ].filter(Boolean);

                return (
                  <article className="customer-service-card" key={service.serviceTypeId}>
                    <img
                      className="service-card-art"
                      src={image}
                      alt={`${service.serviceName} service illustration`}
                      loading="lazy"
                      decoding="async"
                      onError={(event) => {
                        event.currentTarget.onerror = null;
                        event.currentTarget.src = inspectionImage;
                      }}
                    />
                    <div className="customer-service-card__body">
                      <h4>{service.serviceName}</h4>
                      {service.description && (
                        <p className="customer-service-card__description">
                          {service.description}
                        </p>
                      )}
                      <div className="customer-service-card__details">
                        <span>{service.estimatedDuration} min</span>
                        <strong>₱{Number(service.basePrice).toLocaleString()}</strong>
                      </div>
                      {recommendedIntervals.length > 0 && (
                        <p className="customer-service-card__interval">
                          Recommended: {recommendedIntervals.join(' / ')}
                        </p>
                      )}
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() =>
                          navigate('/reservations', {
                            state: { serviceTypeId: service.serviceTypeId },
                          })
                        }
                      >
                        Reserve this service
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Service</th>
                  <th>Duration</th>
                  <th>Base Price</th>
                  <th>Recommended Interval</th>
                  <th>Status</th>
                  {isManager && <th>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {services.map((s) => (
                  <tr key={s.serviceTypeId}>
                    <td>
                      <strong>{s.serviceName}</strong>
                      {s.description && (
                        <div style={{ fontSize: 12, color: '#64748b' }}>
                          {s.description}
                        </div>
                      )}
                    </td>
                    <td>{s.estimatedDuration} mins</td>
                    <td>₱{Number(s.basePrice).toLocaleString()}</td>
                    <td>
                      {s.recommendedIntervalKm
                        ? `${s.recommendedIntervalKm.toLocaleString()} km`
                        : '—'}{' '}
                      /{' '}
                      {s.recommendedIntervalMonths
                        ? `${s.recommendedIntervalMonths} mos`
                        : '—'}
                    </td>
                    <td>
                      <StatusBadge status={s.isActive ? 'ACTIVE' : 'DISABLED'} />
                    </td>
                    {isManager && (
                      <td>
                        <div className="actions-row">
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => toggleActive(s)}
                          >
                            {s.isActive ? 'Deactivate' : 'Activate'}
                          </button>
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            onClick={() => handleDelete(s)}
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
