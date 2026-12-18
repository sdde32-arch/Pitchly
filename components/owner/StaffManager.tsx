import React, { useEffect, useState } from 'react';
import { StaffMember } from '../../types';
import { OwnerService } from '../../services/owner';
import { useUser } from '../../context/UserContext';
import {
  UserPlus,
  Trash2,
  Phone,
  Loader2,
  X,
  Users,
  UserCheck,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';

export const StaffManager: React.FC = () => {
  const { loading: authLoading } = useUser();
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [failedAvatarIds, setFailedAvatarIds] = useState<Set<string>>(new Set());

  // Form State
  const [newStaff, setNewStaff] = useState({ name: '', phone: '', role: 'CARETAKER' });
  const [isSubmitting, setIsSubmitting] = useState(false);

  const load = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await OwnerService.getStaff();
      setStaff(data || []);
    } catch (err) {
      console.error('Failed to load staff roster:', err);
      setLoadError('Could not load your staff roster. Check your connection and try again.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!authLoading) {
      void load();
    }
  }, [authLoading]);

  const handleAddStaff = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleanName = newStaff.name.trim();
    const cleanPhone = newStaff.phone.trim();
    if (!cleanName || !cleanPhone || isSubmitting) return;

    setIsSubmitting(true);
    setActionError(null);

    const staffObj: StaffMember = {
      id: `s-${Date.now()}`,
      name: cleanName,
      role: newStaff.role as any,
      phone: cleanPhone,
    };

    try {
      await OwnerService.addStaff(staffObj);
      await load();
      setShowModal(false);
      setNewStaff({ name: '', phone: '', role: 'CARETAKER' });
    } catch (err) {
      console.error('Failed to add staff member:', err);
      setActionError('Could not save staff member. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const confirmDelete = async () => {
    if (!showDeleteConfirm || isDeleting) return;
    setIsDeleting(true);
    setActionError(null);
    try {
      await OwnerService.deleteStaff(showDeleteConfirm);
      setStaff((prev) => prev.filter((s) => s.id !== showDeleteConfirm));
      setShowDeleteConfirm(null);
    } catch (err) {
      console.error('Failed to remove staff member:', err);
      setActionError('Could not remove staff member. Please try again.');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-5 animate-fadeIn font-sans w-full">
      {/* Compact Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-surface-card border border-border-subtle rounded-2xl p-4 shadow-xs">
        <div className="min-w-0">
          <p className="text-sm font-extrabold text-text-primary tabular-nums">
            Venue Roster ({staff.length})
          </p>
          <p className="text-xs text-text-secondary mt-0.5">
            Keep caretaker and shift-manager phone contacts ready for matchday coordination.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setActionError(null);
            setShowModal(true);
          }}
          className="min-h-[44px] px-4 py-2.5 bg-cta-bg hover:bg-cta-bg-hover text-cta-text font-extrabold text-xs rounded-xl flex items-center justify-center gap-1.5 shadow-sm active:scale-95 transition-all cursor-pointer self-start sm:self-auto shrink-0"
        >
          <UserPlus size={15} strokeWidth={2.5} />
          <span>Add Staff Member</span>
        </button>
      </div>

      {actionError && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-status-error-tint border border-status-error/40 text-status-error text-xs font-bold flex items-center justify-between gap-2"
        >
          <span className="flex items-center gap-2">
            <AlertCircle size={15} className="shrink-0" />
            {actionError}
          </span>
          <button
            type="button"
            onClick={() => setActionError(null)}
            aria-label="Dismiss error"
            className="p-1 rounded-md hover:bg-black/10 cursor-pointer"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Staff Grid */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-36 rounded-2xl bg-surface-card border border-border-subtle animate-pulse"
            />
          ))}
        </div>
      ) : loadError ? (
        <div className="bg-surface-card border border-status-error/40 rounded-2xl p-6 text-center space-y-3">
          <AlertCircle size={28} className="mx-auto text-status-error" />
          <p className="text-sm font-bold text-text-primary">{loadError}</p>
          <button
            type="button"
            onClick={() => void load()}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-cta-bg hover:bg-cta-bg-hover text-cta-text text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer"
          >
            <RefreshCw size={14} />
            <span>Retry</span>
          </button>
        </div>
      ) : staff.length === 0 ? (
        <div className="text-center py-14 bg-surface-card rounded-2xl border border-border-subtle p-6 space-y-3">
          <Users size={34} className="mx-auto opacity-40 text-text-tertiary" />
          <p className="text-sm font-bold text-text-primary">
            No staff members added yet
          </p>
          <p className="text-xs text-text-secondary max-w-sm mx-auto">
            Add your pitch caretakers and managers so you can call them in one tap during busy matchdays.
          </p>
          <button
            type="button"
            onClick={() => setShowModal(true)}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-cta-bg hover:bg-cta-bg-hover text-cta-text text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <UserPlus size={15} />
            <span>Add First Staff Member</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
          {staff.map((member) => (
            <div
              key={member.id}
              className="bg-surface-card p-4 sm:p-5 rounded-2xl border border-border-subtle hover:border-border-prominent transition-all flex flex-col justify-between gap-4 shadow-xs"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-11 h-11 bg-surface-raised rounded-xl flex items-center justify-center text-[#A78BFA] shrink-0 border border-border-subtle overflow-hidden">
                    {member.avatar && !failedAvatarIds.has(member.id) ? (
                      <img
                        src={member.avatar}
                        alt={member.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                        onError={() => setFailedAvatarIds((prev) => new Set(prev).add(member.id))}
                      />
                    ) : (
                      <UserCheck size={20} />
                    )}
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-extrabold text-sm text-text-primary truncate">
                      {member.name}
                    </h3>
                    <div className="mt-1">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider border ${
                          member.role === 'MANAGER'
                            ? 'bg-[#A78BFA]/10 text-[#A78BFA] border-[#A78BFA]/30'
                            : 'bg-[#38BDF8]/10 text-[#38BDF8] border-[#38BDF8]/30'
                        }`}
                      >
                        {member.role}
                      </span>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setShowDeleteConfirm(member.id)}
                  className="w-9 h-9 rounded-lg bg-surface-raised hover:bg-[#EF4444]/10 text-text-tertiary hover:text-[#EF4444] border border-border-subtle flex items-center justify-center transition-colors cursor-pointer shrink-0"
                  title="Remove member"
                  aria-label={`Remove ${member.name}`}
                >
                  <Trash2 size={14} />
                </button>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-border-subtle text-xs gap-2">
                <span className="text-text-secondary font-medium truncate tabular-nums">
                  {member.phone}
                </span>
                <a
                  href={`tel:${member.phone}`}
                  className="min-h-[38px] px-3 bg-surface-raised hover:bg-border-subtle border border-border-subtle rounded-lg text-xs font-bold text-text-primary flex items-center gap-1.5 transition-all shrink-0"
                >
                  <Phone size={12} />
                  <span>Call</span>
                </a>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add Staff Modal */}
      {showModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs animate-fadeIn"
          onClick={() => !isSubmitting && setShowModal(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Add staff member"
            onClick={(e) => e.stopPropagation()}
            className="bg-surface-card border border-border-subtle w-full max-w-sm rounded-2xl p-5 shadow-2xl space-y-4"
          >
            <div className="flex justify-between items-center pb-3 border-b border-border-subtle">
              <h3 className="text-sm font-extrabold text-text-primary">
                Add Staff Member
              </h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                aria-label="Close modal"
                className="w-9 h-9 rounded-lg flex items-center justify-center text-text-secondary hover:text-text-primary bg-surface-raised cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleAddStaff} className="space-y-3.5">
              <div>
                <label className="text-xs font-bold text-text-secondary mb-1 block">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={newStaff.name}
                  onChange={(e) => setNewStaff({ ...newStaff, name: e.target.value })}
                  placeholder="e.g. Samuel Okello"
                  className="w-full bg-surface-raised border border-border-subtle rounded-xl px-3.5 min-h-[44px] text-sm font-semibold text-text-primary outline-none focus:border-border-prominent"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-text-secondary mb-1 block">
                  Phone Number
                </label>
                <input
                  type="tel"
                  required
                  value={newStaff.phone}
                  onChange={(e) => setNewStaff({ ...newStaff, phone: e.target.value })}
                  placeholder="e.g. 0772 123 456"
                  className="w-full bg-surface-raised border border-border-subtle rounded-xl px-3.5 min-h-[44px] text-sm font-semibold text-text-primary outline-none focus:border-border-prominent"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-text-secondary mb-1 block">
                  Role
                </label>
                <select
                  value={newStaff.role}
                  onChange={(e) => setNewStaff({ ...newStaff, role: e.target.value })}
                  className="w-full bg-surface-raised border border-border-subtle rounded-xl px-3 min-h-[44px] text-sm font-semibold text-text-primary outline-none focus:border-border-prominent"
                >
                  <option value="CARETAKER">Caretaker</option>
                  <option value="MANAGER">Manager</option>
                </select>
              </div>

              <button
                type="submit"
                disabled={isSubmitting || !newStaff.name.trim() || !newStaff.phone.trim()}
                className="w-full bg-cta-bg hover:bg-cta-bg-hover text-cta-text min-h-[44px] rounded-xl font-extrabold text-xs shadow-sm mt-2 flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer active:scale-95 transition-all"
              >
                {isSubmitting ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  <>
                    <UserPlus size={15} />
                    <span>Add Member</span>
                  </>
                )}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {showDeleteConfirm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs animate-fadeIn"
          onClick={() => !isDeleting && setShowDeleteConfirm(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Confirm remove staff member"
            onClick={(e) => e.stopPropagation()}
            className="bg-surface-card border border-border-subtle w-full max-w-sm rounded-2xl p-5 shadow-2xl text-center space-y-4"
          >
            <div className="w-12 h-12 bg-[#EF4444]/10 text-[#EF4444] rounded-xl flex items-center justify-center mx-auto border border-[#EF4444]/20">
              <Trash2 size={22} />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-text-primary">
                Remove Staff Member?
              </h3>
              <p className="text-xs text-text-secondary mt-1">
                This removes them from your venue contact roster.
              </p>
            </div>

            <div className="flex gap-2.5 pt-2">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setShowDeleteConfirm(null)}
                className="flex-1 min-h-[44px] rounded-xl text-xs font-bold text-text-secondary bg-surface-raised hover:bg-border-subtle transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={confirmDelete}
                className="flex-1 min-h-[44px] rounded-xl text-xs font-bold text-white bg-[#EF4444] hover:bg-[#EF4444]/90 transition-colors cursor-pointer shadow-sm inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                {isDeleting && <Loader2 size={14} className="animate-spin" />}
                <span>Remove</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
