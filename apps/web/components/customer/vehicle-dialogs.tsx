'use client';

import { useState } from 'react';
import { useForm, type FieldError } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { createVehicleSchema, type CreateVehicleInput } from '@servicego/shared';
import { toast } from 'sonner';
import { clsx } from 'clsx';
import { Bike, Car, Loader2 } from 'lucide-react';
import { fetcher } from '@/lib/fetcher';
import { Plate } from '@/components/customer/plate';
import { Modal, ModalActions } from '@/components/customer/modal';
import { btnDanger, btnPrimary, btnSecondary } from '@/components/customer/ui';

export interface EditableVehicle {
  id: string;
  plate_number: string;
  brand: string;
  model: string;
  year: number;
  vehicle_type: 'mobil' | 'motor';
  last_odometer_km: number;
}

const inputClass =
  'h-11 w-full rounded-ctl border bg-white px-3.5 text-[15px] text-slate-900 placeholder:text-slate-500 transition-colors dark:bg-slate-950 dark:text-white dark:placeholder:text-slate-500';
const labelClass = 'block text-sm font-medium text-slate-800 dark:text-slate-200';
const errorTextClass = 'text-sm text-red-700 dark:text-red-300';

function borderFor(error?: unknown) {
  return error ? 'border-red-500 dark:border-red-500' : 'border-slate-300 dark:border-slate-700';
}

/** Pesan bawaan zod untuk angka kosong berbahasa Inggris; ganti dengan kalimat yang jelas. */
function fieldMessage(err: FieldError | undefined, fallback: string) {
  if (!err) return null;
  const msg = err.message ?? '';
  return !msg || /expected|nan|required|invalid/i.test(msg) ? fallback : msg;
}

/**
 * Semua dialog kendaraan (tambah / ubah / hapus) + mutasinya dalam satu tempat,
 * supaya bisa dipakai di mana saja (booking, dll). Pakai hook untuk membukanya.
 */
export function useVehicleManager(onAdded?: (createdId?: string) => void) {
  const qc = useQueryClient();
  const [formOpen, setFormOpen] = useState(false);
  const [editVehicle, setEditVehicle] = useState<EditableVehicle | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<EditableVehicle | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors }
  } = useForm<CreateVehicleInput>({ resolver: zodResolver(createVehicleSchema) });

  const saveMutation = useMutation({
    mutationFn: (data: CreateVehicleInput) =>
      editVehicle
        ? fetcher(`/vehicles/${editVehicle.id}`, { method: 'PUT', body: JSON.stringify(data) })
        : fetcher<{ id?: string }>('/vehicles', { method: 'POST', body: JSON.stringify(data) }),
    onSuccess: (res: unknown) => {
      toast.success(editVehicle ? 'Data kendaraan diperbarui' : 'Kendaraan ditambahkan');
      qc.invalidateQueries({ queryKey: ['vehicles'] });
      setFormOpen(false);
      if (!editVehicle) onAdded?.((res as { id?: string } | null)?.id);
    },
    onError: (e: Error) => toast.error(e.message || 'Gagal menyimpan kendaraan')
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => fetcher(`/vehicles/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.success('Kendaraan dihapus');
      qc.invalidateQueries({ queryKey: ['vehicles'] });
      setDeleteTarget(null);
    },
    onError: (e: Error) => toast.error(e.message || 'Gagal menghapus kendaraan')
  });

  function openAdd() {
    setEditVehicle(null);
    reset({
      plate_number: '',
      brand: '',
      model: '',
      year: new Date().getFullYear(),
      vehicle_type: 'mobil',
      last_odometer_km: 0
    });
    setFormOpen(true);
  }

  function openEdit(v: EditableVehicle) {
    setEditVehicle(v);
    reset({
      plate_number: v.plate_number,
      brand: v.brand,
      model: v.model,
      year: v.year,
      vehicle_type: v.vehicle_type,
      last_odometer_km: v.last_odometer_km
    });
    setFormOpen(true);
  }

  const dialogs = (
    <>
      <Modal open={formOpen} onClose={() => setFormOpen(false)} title={editVehicle ? 'Ubah data kendaraan' : 'Tambah kendaraan'}>
        <form onSubmit={handleSubmit((d) => saveMutation.mutate(d))} noValidate className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="plate_number" className={labelClass}>
              Nomor polisi
            </label>
            <input
              id="plate_number"
              autoComplete="off"
              autoCapitalize="characters"
              placeholder="B 1234 XYZ"
              aria-invalid={errors.plate_number ? true : undefined}
              {...register('plate_number')}
              className={clsx(inputClass, 'font-mono uppercase placeholder:font-sans placeholder:normal-case', borderFor(errors.plate_number))}
            />
            {errors.plate_number && <p className={errorTextClass}>{fieldMessage(errors.plate_number, 'Nomor polisi wajib diisi.')}</p>}
          </div>

          <fieldset className="space-y-1.5">
            <legend className={labelClass}>Jenis kendaraan</legend>
            <div className="grid grid-cols-2 gap-2 pt-1.5">
              {(
                [
                  { value: 'mobil', label: 'Mobil', icon: Car },
                  { value: 'motor', label: 'Motor', icon: Bike }
                ] as const
              ).map(({ value, label, icon: Icon }) => (
                <label
                  key={value}
                  className="flex min-h-[44px] cursor-pointer items-center gap-2 rounded-ctl border border-slate-300 px-3.5 text-[15px] font-medium text-slate-800 has-[:checked]:border-primary-600 has-[:checked]:bg-primary-50 has-[:checked]:text-primary-700 dark:border-slate-700 dark:text-slate-200 dark:has-[:checked]:border-primary-500 dark:has-[:checked]:bg-primary-900/40 dark:has-[:checked]:text-primary-100 transition-colors"
                >
                  <input type="radio" value={value} {...register('vehicle_type')} className="h-4 w-4 accent-primary-600" />
                  <Icon className="h-4 w-4" aria-hidden />
                  {label}
                </label>
              ))}
            </div>
            {errors.vehicle_type && <p className={errorTextClass}>{fieldMessage(errors.vehicle_type, 'Pilih jenis kendaraan.')}</p>}
          </fieldset>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="brand" className={labelClass}>
                Merek
              </label>
              <input
                id="brand"
                placeholder="Toyota, Honda"
                aria-invalid={errors.brand ? true : undefined}
                {...register('brand')}
                className={clsx(inputClass, borderFor(errors.brand))}
              />
              {errors.brand && <p className={errorTextClass}>{fieldMessage(errors.brand, 'Merek wajib diisi.')}</p>}
            </div>
            <div className="space-y-1.5">
              <label htmlFor="model" className={labelClass}>
                Model
              </label>
              <input
                id="model"
                placeholder="Avanza, Beat"
                aria-invalid={errors.model ? true : undefined}
                {...register('model')}
                className={clsx(inputClass, borderFor(errors.model))}
              />
              {errors.model && <p className={errorTextClass}>{fieldMessage(errors.model, 'Model wajib diisi.')}</p>}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="year" className={labelClass}>
                Tahun pembuatan
              </label>
              <input
                id="year"
                type="number"
                inputMode="numeric"
                aria-invalid={errors.year ? true : undefined}
                {...register('year', { valueAsNumber: true })}
                className={clsx(inputClass, borderFor(errors.year))}
              />
              {errors.year && <p className={errorTextClass}>{fieldMessage(errors.year, 'Isi tahun pembuatan, misalnya 2020.')}</p>}
            </div>
            <div className="space-y-1.5">
              <label htmlFor="last_odometer_km" className={labelClass}>
                Odometer terakhir (km)
              </label>
              <input
                id="last_odometer_km"
                type="number"
                inputMode="numeric"
                min={0}
                aria-invalid={errors.last_odometer_km ? true : undefined}
                {...register('last_odometer_km', { valueAsNumber: true })}
                className={clsx(inputClass, borderFor(errors.last_odometer_km))}
              />
              {errors.last_odometer_km && (
                <p className={errorTextClass}>{fieldMessage(errors.last_odometer_km, 'Isi angka km, atau 0 kalau belum tahu.')}</p>
              )}
            </div>
          </div>

          <ModalActions>
            <button type="button" onClick={() => setFormOpen(false)} className={btnSecondary}>
              Batal
            </button>
            <button type="submit" disabled={saveMutation.isPending} className={btnPrimary}>
              {saveMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
              {saveMutation.isPending ? 'Menyimpan...' : editVehicle ? 'Simpan perubahan' : 'Tambah kendaraan'}
            </button>
          </ModalActions>
        </form>
      </Modal>

      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Hapus kendaraan?"
        description={
          deleteTarget && (
            <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <Plate number={deleteTarget.plate_number} size="sm" />
              <span>
                {deleteTarget.brand} {deleteTarget.model} akan dihapus dari akun kamu.
              </span>
            </span>
          )
        }
      >
        <ModalActions>
          <button type="button" onClick={() => setDeleteTarget(null)} className={btnSecondary}>
            Batal
          </button>
          <button
            type="button"
            disabled={deleteMutation.isPending}
            onClick={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
            className={btnDanger}
          >
            {deleteMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
            {deleteMutation.isPending ? 'Menghapus...' : 'Ya, hapus'}
          </button>
        </ModalActions>
      </Modal>
    </>
  );

  return { openAdd, openEdit, askDelete: setDeleteTarget, dialogs };
}
