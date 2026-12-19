/**
 * ============================================================
 * TAP TERMINAL - COMPONENTE DE USUARIOS
 * ============================================================
 *
 * Archivo:
 *     frontend/src/app/pages/users/users.component.ts
 *
 * Responsabilidad:
 *     Administrar la pantalla de usuarios del sistema.
 *
 * Funcionalidades:
 *     - Listar, crear, editar y eliminar usuarios.
 *     - Ver el detalle de un usuario (con sus perfiles).
 *     - Seleccionar y validar la fotografía de perfil.
 *     - Validar nombre, correo, teléfono y contraseña.
 *     - Asignar perfiles de autorización al usuario.
 *     - Exportar el listado a Excel y a PDF.
 *
 * API utilizada (Laravel):
 *     GET    /api/users
 *     POST   /api/users
 *     PUT    /api/users/{id}
 *     DELETE /api/users/{id}
 *     GET    /api/access-profiles
 *
 * Seguridad:
 *     El token de sesión lo agrega AuthInterceptor en cada petición.
 *     El cierre de sesión está en shared/navbar/navbar.component.ts.
 * ============================================================
 */

import { CommonModule, formatDate } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';

import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

import { environment } from '../../../environments/environment';
import { AccessProfile } from '../../models/auth';
import { AccessProfileService } from '../../services/access-profile.service';
import {
  User,
  UserResponse,
  UserService
} from '../../services/user.service';

/**
 * Formato de fecha que pide el examen: DD/MM/YYYY HH:MM.
 * Ejemplo: 18/12/2026 14:30
 */
const DATE_FORMAT = 'dd/MM/yyyy HH:mm';

/** Formatos de imagen permitidos para la fotografía de perfil. */
const ALLOWED_PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

/** Tamaño máximo de la fotografía: 2 MB. */
const MAX_PHOTO_SIZE = 2 * 1024 * 1024;

@Component({
  selector: 'app-users',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './users.component.html',
  styleUrl: './users.component.css'
})
export class UsersComponent implements OnInit {

  // ==========================================================
  // PROPIEDADES (el HTML las lee para pintar la pantalla)
  // ==========================================================

  /**
   * Dirección base del backend. Viene de environment.ts, así
   * que si cambia el puerto solo se edita en ese archivo.
   * Laravel publica las fotos de storage/app/public en /storage.
   */
  private readonly backendUrl = environment.backendUrl;

  /** Lista de usuarios que se muestra en la tabla. */
  users: User[] = [];

  /** Perfiles de autorización disponibles para asignar. */
  accessProfiles: AccessProfile[] = [];

  /** true mientras se cargan los perfiles de autorización. */
  loadingProfiles = false;

  /**
   * IDs de los perfiles asignados al usuario que se crea o edita.
   * Laravel los recibe como profile_ids[].
   */
  selectedProfileIds: string[] = [];

  /** true = el formulario está visible. */
  showForm = false;

  /** null = se está creando un usuario; con valor = se está editando. */
  editingUserId: string | null = null;

  /**
   * Datos del formulario. La contraseña nunca llega desde Laravel:
   * solo se usa al crear o si se cambia al editar.
   */
  form = {
    name: '',
    email: '',
    phone: '',
    password: ''
  };

  /** Fotografía elegida (JPG, PNG o WEBP, máximo 2 MB). */
  selectedFile: File | null = null;

  /** Nombre del archivo elegido, para mostrarlo en pantalla. */
  selectedFileName = '';

  /** Usuario que se muestra en la ventana de detalle. */
  selectedUser: User | null = null;

  /** true = la ventana de detalle está visible. */
  showDetailModal = false;

  /** Texto y tipo del mensaje que se muestra al usuario. */
  message = '';
  messageType: 'success' | 'error' | 'info' = 'info';

  /** true mientras se guarda, para evitar envíos dobles. */
  saving = false;

  // ==========================================================
  // INICIALIZACIÓN
  // ==========================================================

  constructor(
    private readonly userService: UserService,
    private readonly accessProfileService: AccessProfileService
  ) {}

  /** Al abrir la pantalla se cargan los usuarios y los perfiles. */
  ngOnInit(): void {
    this.loadUsers();
    this.loadAccessProfiles();
  }

  // ==========================================================
  // CARGA DE DATOS
  // ==========================================================

  /** Pide la lista de usuarios al backend: GET /api/users. */
  loadUsers(): void {
    this.userService.getUsers().subscribe({
      next: (response: UserResponse) => {
        this.users = Array.isArray(response.data) ? response.data : [];
      },
      error: (error: unknown) => {
        console.error('Error al cargar usuarios:', error);
        this.users = [];
        this.showMessage('error', 'No fue posible cargar los usuarios.');
      }
    });
  }

  /** Pide los perfiles de autorización: GET /api/access-profiles. */
  loadAccessProfiles(): void {
    this.loadingProfiles = true;

    this.accessProfileService.getAll().subscribe({
      next: (response) => {
        this.accessProfiles = response.data ?? [];
      },
      error: (error: Error) => {
        console.error('Error al cargar perfiles de autorización:', error);
        this.accessProfiles = [];
        this.loadingProfiles = false;
        this.showMessage(
          'error',
          error.message ||
            'No fue posible cargar los perfiles de autorización.'
        );
      },
      complete: () => {
        this.loadingProfiles = false;
      }
    });
  }

  // ==========================================================
  // PERFILES DE AUTORIZACIÓN
  // ==========================================================

  /** Indica si un perfil está marcado en el formulario. */
  isProfileSelected(profileId: string): boolean {
    return this.selectedProfileIds.includes(String(profileId));
  }

  /** Marca el perfil si no estaba marcado, o lo desmarca si lo estaba. */
  toggleProfile(profileId: string): void {
    const id = String(profileId);
    const index = this.selectedProfileIds.indexOf(id);

    if (index >= 0) {
      this.selectedProfileIds.splice(index, 1);
      return;
    }

    this.selectedProfileIds.push(id);
  }

  /** Nombres de los perfiles del usuario, separados por coma. */
  getUserProfileNames(user: User): string {
    if (!user.profiles || user.profiles.length === 0) {
      return 'Sin perfiles';
    }

    return user.profiles
      .map((profile) => profile.name)
      .filter(Boolean)
      .join(', ');
  }

  /** Códigos de los perfiles del usuario, separados por coma. */
  getUserProfileCodes(user: User): string {
    if (!user.profiles || user.profiles.length === 0) {
      return 'Sin perfiles';
    }

    return user.profiles
      .map((profile) => profile.code)
      .filter(Boolean)
      .join(', ');
  }

  // ==========================================================
  // FOTOGRAFÍA DE PERFIL
  // ==========================================================

  /**
   * Arma la dirección completa de la foto.
   * Ejemplo: "profile-photos/a.png" -> http://127.0.0.1:8080/storage/profile-photos/a.png
   */
  getProfilePhotoUrl(photoPath: string | null | undefined): string {
    const photo = (photoPath ?? '').trim();

    if (!photo) {
      return '';
    }

    // Si ya es una dirección completa, se usa tal cual.
    if (photo.startsWith('http://') || photo.startsWith('https://')) {
      return photo;
    }

    // Se quitan las "/" iniciales para no duplicarlas.
    const path = photo.replace(/^\/+/, '');

    // Si ya empieza con "storage/", no se vuelve a agregar.
    if (path.startsWith('storage/')) {
      return `${this.backendUrl}/${path}`;
    }

    return `${this.backendUrl}/storage/${path}`;
  }

  /** Se ejecuta cuando el usuario elige un archivo de imagen. */
  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;

    // El usuario canceló la selección.
    if (!input.files || input.files.length === 0) {
      this.clearSelectedFile();
      return;
    }

    const file = input.files[0];

    if (!ALLOWED_PHOTO_TYPES.includes(file.type)) {
      this.showMessage('error', 'La fotografía debe ser JPG, PNG o WEBP.');
      input.value = '';
      this.clearSelectedFile();
      return;
    }

    if (file.size > MAX_PHOTO_SIZE) {
      this.showMessage('error', 'La fotografía no puede superar 2 MB.');
      input.value = '';
      this.clearSelectedFile();
      return;
    }

    // El archivo es válido: se guarda y se borra cualquier aviso de error
    // anterior (por ejemplo, el de un archivo que sí superaba los 2 MB).
    this.clearMessage();
    this.selectedFile = file;
    this.selectedFileName = file.name;
  }

  /** Olvida la fotografía elegida. */
  private clearSelectedFile(): void {
    this.selectedFile = null;
    this.selectedFileName = '';
  }

  // ==========================================================
  // FORMULARIO: ABRIR, EDITAR, VER Y CANCELAR
  // ==========================================================

  /** Abre el formulario vacío para crear un usuario. */
  showCreateForm(): void {
    this.closeDetailModal();
    this.clearMessage();
    this.resetFormValues();
    this.editingUserId = null;
    this.showForm = true;
  }

  /** Abre el formulario con los datos del usuario para editarlo. */
  editUser(user: User): void {
    this.closeDetailModal();
    this.clearMessage();

    if (!user.id) {
      this.showMessage(
        'error',
        'El usuario no tiene un identificador válido.'
      );
      return;
    }

    this.editingUserId = String(user.id);

    // La contraseña se deja vacía: solo se cambia si se escribe una nueva.
    this.form = {
      name: user.name ?? '',
      email: user.email ?? '',
      phone: user.phone ?? '',
      password: ''
    };

    // Se marcan los perfiles que el usuario ya tiene.
    this.selectedProfileIds = (user.profiles ?? [])
      .map((profile) => String(profile.id))
      .filter((profileId) => Boolean(profileId));

    this.clearSelectedFile();
    this.showForm = true;
  }

  /** Abre la ventana con el detalle del usuario. */
  viewUser(user: User): void {
    this.clearMessage();
    this.selectedUser = user;
    this.showDetailModal = true;
  }

  /** Cierra la ventana de detalle. */
  closeDetailModal(): void {
    this.showDetailModal = false;
    this.selectedUser = null;
  }

  /** Cierra el formulario sin guardar (no se puede mientras se guarda). */
  cancelForm(): void {
    if (this.saving) {
      return;
    }

    this.resetForm();
  }

  /** Cierra el formulario y borra lo capturado. */
  resetForm(): void {
    this.showForm = false;
    this.editingUserId = null;
    this.resetFormValues();
  }

  /** Deja todos los campos del formulario en blanco. */
  private resetFormValues(): void {
    this.form = {
      name: '',
      email: '',
      phone: '',
      password: ''
    };

    this.clearSelectedFile();
    this.selectedProfileIds = [];
  }

  // ==========================================================
  // GUARDAR (CREAR O ACTUALIZAR)
  // ==========================================================

  /**
   * Valida el formulario y lo envía al backend.
   *   - Si editingUserId es null: crea el usuario (POST /api/users).
   *   - Si tiene valor: lo actualiza (PUT /api/users/{id}).
   */
  saveUser(): void {
    // Evita enviar dos veces si se hace clic repetido.
    if (this.saving) {
      return;
    }

    this.clearMessage();

    const formData = this.buildFormData();

    // Si hubo un error de validación, buildFormData() ya mostró el mensaje.
    if (!formData) {
      return;
    }

    this.saving = true;

    if (this.editingUserId === null) {
      this.createUser(formData);
      return;
    }

    this.updateUser(this.editingUserId, formData);
  }

  /**
   * Valida los campos y arma el FormData que espera Laravel.
   * Devuelve null (y muestra el motivo) si algo no es válido.
   */
  private buildFormData(): FormData | null {
    const isCreating = this.editingUserId === null;

    // --- Nombre ---
    const name = this.cleanValue(this.form.name);

    if (!name) {
      this.showMessage('error', 'El nombre es obligatorio.');
      return null;
    }

    // --- Correo ---
    const email = this.cleanValue(this.form.email);

    if (!email) {
      this.showMessage('error', 'El correo electrónico es obligatorio.');
      return null;
    }

    if (!this.isValidEmail(email)) {
      this.showMessage('error', 'Introduce un correo electrónico válido.');
      return null;
    }

    // --- Teléfono (opcional, con código de país) ---
    const phone = this.cleanValue(this.form.phone);

    if (phone && !this.isValidPhone(phone)) {
      this.showMessage(
        'error',
        'El teléfono debe incluir código de país, por ejemplo +523141234567.'
      );
      return null;
    }

    // --- Contraseña (obligatoria al crear, opcional al editar) ---
    const password = this.form.password ?? '';

    if (isCreating && !password) {
      this.showMessage(
        'error',
        'La contraseña es obligatoria para crear un usuario.'
      );
      return null;
    }

    if (password && password.length < 8) {
      this.showMessage(
        'error',
        'La contraseña debe tener al menos 8 caracteres.'
      );
      return null;
    }

    // --- Fotografía (obligatoria al crear, opcional al editar) ---
    if (isCreating && !this.selectedFile) {
      this.showMessage('error', 'La fotografía de perfil es obligatoria.');
      return null;
    }

    // --- Perfiles (al menos uno) ---
    if (this.selectedProfileIds.length === 0) {
      this.showMessage(
        'error',
        'Debes asignar al menos un perfil de autorización.'
      );
      return null;
    }

    // --- Armado del FormData ---
    const formData = new FormData();

    formData.append('name', name);
    formData.append('email', email);

    if (phone) {
      formData.append('phone', phone);
    }

    if (password) {
      formData.append('password', password);
    }

    if (this.selectedFile) {
      formData.append('profile_photo', this.selectedFile);
    }

    // Laravel espera una lista llamada profile_ids[].
    this.selectedProfileIds.forEach((profileId: string) => {
      formData.append('profile_ids[]', profileId);
    });

    return formData;
  }

  /** Envía el alta de un usuario nuevo: POST /api/users. */
  private createUser(formData: FormData): void {
    this.userService.createUser(formData).subscribe({
      next: (response: UserResponse) => {
        // Se agrega el nuevo usuario a la tabla sin recargar.
        if (!Array.isArray(response.data)) {
          this.users = [...this.users, response.data];
        }

        this.showMessage(
          'success',
          response.message || 'Usuario creado correctamente.'
        );
        this.resetForm();
      },
      error: (error: unknown) => {
        console.error('Error al crear usuario:', error);
        this.handleApiError(error, 'No fue posible crear el usuario.');
        this.saving = false;
      },
      complete: () => {
        this.saving = false;
      }
    });
  }

  /** Envía la edición de un usuario existente: PUT /api/users/{id}. */
  private updateUser(userId: string, formData: FormData): void {
    this.userService.updateUser(userId, formData).subscribe({
      next: (response: UserResponse) => {
        if (!Array.isArray(response.data)) {
          const updatedUser = response.data as User;

          // Se reemplaza el usuario editado dentro de la tabla.
          this.users = this.users.map((user: User): User =>
            String(user.id ?? '') === userId ? updatedUser : user
          );

          // Si su detalle estaba abierto, también se actualiza.
          if (
            this.selectedUser &&
            String(this.selectedUser.id ?? '') === userId
          ) {
            this.selectedUser = updatedUser;
          }
        }

        this.showMessage(
          'success',
          response.message || 'Usuario actualizado correctamente.'
        );
        this.resetForm();
      },
      error: (error: unknown) => {
        console.error('Error al actualizar usuario:', error);
        this.handleApiError(error, 'No fue posible actualizar el usuario.');
        this.saving = false;
      },
      complete: () => {
        this.saving = false;
      }
    });
  }

  // ==========================================================
  // ELIMINAR
  // ==========================================================

  /** Pide confirmación y elimina el usuario: DELETE /api/users/{id}. */
  deleteUser(user: User): void {
    if (!user.id) {
      this.showMessage(
        'error',
        'El usuario no tiene un identificador válido.'
      );
      return;
    }

    const confirmed = window.confirm(
      `¿Deseas eliminar el usuario "${user.name}"?`
    );

    if (!confirmed) {
      return;
    }

    const userId = String(user.id);

    this.userService.deleteUser(userId).subscribe({
      next: (response: { message: string }) => {
        // Se quita el usuario de la tabla sin recargar.
        this.users = this.users.filter(
          (item: User): boolean => String(item.id ?? '') !== userId
        );

        // Si su detalle estaba abierto, se cierra.
        if (
          this.selectedUser &&
          String(this.selectedUser.id ?? '') === userId
        ) {
          this.closeDetailModal();
        }

        this.showMessage(
          'success',
          response.message || 'Usuario eliminado correctamente.'
        );
      },
      error: (error: unknown) => {
        console.error('Error al eliminar usuario:', error);
        this.handleApiError(error, 'No fue posible eliminar el usuario.');
      }
    });
  }

  // ==========================================================
  // VALIDACIONES Y UTILIDADES
  // ==========================================================

  /** Comprueba que el correo tenga forma de correo (algo@dominio.com). */
  private isValidEmail(email: string): boolean {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  }

  /**
   * Comprueba que el teléfono incluya código de país.
   * Formato: "+" y de 8 a 15 dígitos. Ejemplo: +523141234567
   */
  private isValidPhone(phone: string): boolean {
    return /^\+[1-9]\d{7,14}$/.test(phone);
  }

  /** Convierte el valor a texto y le quita los espacios de los extremos. */
  private cleanValue(value: string | null | undefined): string {
    return String(value ?? '').trim();
  }

  /**
   * Devuelve la fecha con el formato que pide el examen:
   * DD/MM/YYYY HH:MM (por ejemplo 18/12/2026 14:30).
   * Si no hay fecha, devuelve texto vacío.
   */
  private formatCreatedAt(value: string | null | undefined): string {
    return value ? formatDate(value, DATE_FORMAT, 'en-US') : '';
  }

  // ==========================================================
  // MENSAJES Y ERRORES
  // ==========================================================

  /**
   * Muestra el mejor mensaje de error disponible, en este orden:
   *   1. El primer error de validación (HTTP 422) enviado por Laravel.
   *   2. El mensaje general enviado por Laravel.
   *   3. El mensaje genérico recibido en fallbackMessage.
   */
  private handleApiError(error: unknown, fallbackMessage: string): void {
    const apiError = error as {
      status?: number;
      error?: {
        message?: string;
        errors?: Record<string, string[]>;
      };
    };

    // 1) Error de validación: se muestra el primero.
    if (apiError.status === 422 && apiError.error?.errors) {
      const errors = apiError.error.errors;
      const firstField = Object.keys(errors)[0];
      const firstError = firstField ? errors[firstField]?.[0] : '';

      if (firstError) {
        this.showMessage('error', firstError);
        return;
      }
    }

    // 2) Mensaje que mandó el backend.
    if (apiError.error?.message) {
      this.showMessage('error', apiError.error.message);
      return;
    }

    // 3) Mensaje general.
    this.showMessage('error', fallbackMessage);
  }

  /** Muestra un mensaje en pantalla. */
  showMessage(type: 'success' | 'error' | 'info', message: string): void {
    this.messageType = type;
    this.message = message;
  }

  /** Oculta el mensaje en pantalla. */
  clearMessage(): void {
    this.message = '';
  }

  // ==========================================================
  // EXPORTACIONES (la contraseña nunca se exporta)
  // ==========================================================

  /** Descarga el listado de usuarios en un archivo de Excel (.xlsx). */
  exportToExcel(): void {
    if (this.users.length === 0) {
      this.showMessage('info', 'No existen usuarios para exportar.');
      return;
    }

    // Cada usuario se convierte en una fila con sus columnas.
    const rows = this.users.map((user: User) => ({
      'Código': user.code ?? '',
      'Usuario': user.email ?? '',
      'Nombre': user.name ?? '',
      'Teléfono': user.phone ?? '',
      'Perfiles': this.getUserProfileNames(user),
      'Códigos de perfil': this.getUserProfileCodes(user),
      'Fecha de creación': this.formatCreatedAt(user.created_at)
    }));

    const worksheet = XLSX.utils.json_to_sheet(rows);

    // Ancho de cada columna (en caracteres) para que el texto no se corte
    // al abrir el archivo en Excel. Mismo orden que las columnas de 'rows'.
    worksheet['!cols'] = [
      { wch: 14 }, // Código
      { wch: 38 }, // Usuario
      { wch: 24 }, // Nombre
      { wch: 16 }, // Teléfono
      { wch: 42 }, // Perfiles
      { wch: 26 }, // Códigos de perfil
      { wch: 20 }  // Fecha de creación
    ];
    const workbook = XLSX.utils.book_new();

    XLSX.utils.book_append_sheet(workbook, worksheet, 'Usuarios');
    XLSX.writeFile(workbook, 'usuarios-tap-terminal.xlsx');

    this.showMessage('success', 'Archivo Excel generado correctamente.');
  }

  /** Descarga el listado de usuarios en un archivo PDF. */
  exportToPDF(): void {
    if (this.users.length === 0) {
      this.showMessage('info', 'No existen usuarios para exportar.');
      return;
    }

    const doc = new jsPDF();

    // Encabezado del documento.
    doc.setFontSize(18);
    doc.text('TAP Terminal', 14, 18);

    doc.setFontSize(11);
    doc.text('Listado de usuarios', 14, 26);

    doc.setFontSize(9);
    doc.text(
      `Generado: ${formatDate(new Date(), DATE_FORMAT, 'en-US')}`,
      14,
      33
    );

    // Títulos de las columnas.
    const head: string[][] = [
      [
        'Código',
        'Usuario',
        'Nombre',
        'Teléfono',
        'Perfiles',
        'Fecha de creación'
      ]
    ];

    // Una fila por usuario (si falta un dato se muestra "—").
    const body: string[][] = this.users.map((user: User): string[] => [
      String(user.code ?? ''),
      String(user.email ?? ''),
      String(user.name ?? ''),
      String(user.phone ?? '—'),
      this.getUserProfileNames(user),
      this.formatCreatedAt(user.created_at) || '—'
    ]);

    autoTable(doc, {
      head,
      body,
      startY: 40,
      theme: 'grid',
      styles: {
        fontSize: 7,
        cellPadding: 3,
        overflow: 'linebreak'
      },
      headStyles: {
        fontSize: 7
      }
    });

    doc.save('usuarios-tap-terminal.pdf');

    this.showMessage('success', 'Archivo PDF generado correctamente.');
  }
}
