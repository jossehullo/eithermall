'use client';

import { useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { API_BASE_URL } from '@/lib/api';

interface AdminUser {
  _id: string;
  username?: string;
  name?: string;
  email: string;
  phone?: string;
  role: 'admin' | 'staff' | 'user';
  permissions?: string[];
}

type PermissionCatalog = Record<string, Record<string, string>>;

type StaffModalMode = 'create' | 'promote' | null;

interface StaffForm {
  username: string;
  email: string;
  phone: string;
  password: string;
  posPassword: string;
  confirmPosPassword: string;
  permissions: string[];
}

const ITEMS_PER_PAGE = 8;

const emptyStaffForm: StaffForm = {
  username: '',
  email: '',
  phone: '',
  password: '',
  posPassword: '',
  confirmPosPassword: '',
  permissions: [],
};

export default function BackofficeUsersPage() {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [permissionCatalog, setPermissionCatalog] = useState<PermissionCatalog>({});

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | 'staff' | 'user' | 'admin'>('all');
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [loadingPermissions, setLoadingPermissions] = useState(true);

  /* =========================================================
     PERMISSION MANAGER
     ========================================================= */

  const [selectedUser, setSelectedUser] = useState<AdminUser | null>(null);
  const [selectedPermissions, setSelectedPermissions] = useState<string[]>([]);
  const [savingPermissions, setSavingPermissions] = useState(false);

  /* =========================================================
     STAFF MODAL
     ========================================================= */

  const [staffModalMode, setStaffModalMode] = useState<StaffModalMode>(null);

  const [staffForm, setStaffForm] = useState<StaffForm>(emptyStaffForm);

  const [staffTargetUser, setStaffTargetUser] = useState<AdminUser | null>(null);

  const [savingStaff, setSavingStaff] = useState(false);

  const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;

  /* =========================================================
     LOAD USERS + PERMISSIONS
     ========================================================= */

  async function loadData() {
    if (!token) {
      setLoading(false);
      setLoadingPermissions(false);
      return;
    }

    try {
      setLoading(true);
      setLoadingPermissions(true);

      const [usersResponse, permissionsResponse] = await Promise.all([
        axios.get(`${API_BASE_URL}/users`, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }),

        axios.get(`${API_BASE_URL}/users/permissions/catalog`, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }),
      ]);

      setUsers(usersResponse.data);
      setPermissionCatalog(permissionsResponse.data);
    } catch (error) {
      console.error('Failed to load users or permissions:', error);

      alert('Failed to load user management data.');
    } finally {
      setLoading(false);
      setLoadingPermissions(false);
    }
  }

  useEffect(() => {
    loadData();
  }, [token]);

  /* =========================================================
     PROMOTE TO ADMIN
     ========================================================= */

  async function promote(id: string) {
    if (!token) return;

    try {
      const response = await axios.patch(
        `${API_BASE_URL}/users/${id}/make-admin`,
        {},
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      setUsers(prev => prev.map(user => (user._id === id ? response.data.user : user)));

      if (selectedUser?._id === id) {
        setSelectedUser(response.data.user);
      }
    } catch (error) {
      console.error(error);

      alert('Failed to promote user.');
    }
  }

  /* =========================================================
     DEMOTE ADMIN
     ========================================================= */

  async function demote(id: string) {
    if (!token) return;

    try {
      const response = await axios.patch(
        `${API_BASE_URL}/users/${id}/remove-admin`,
        {},
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      setUsers(prev => prev.map(user => (user._id === id ? response.data.user : user)));

      if (selectedUser?._id === id) {
        setSelectedUser(response.data.user);
        setSelectedPermissions(response.data.user.permissions || []);
      }
    } catch (error) {
      console.error(error);

      alert('Failed to remove admin role.');
    }
  }

  /* =========================================================
     OPEN MAKE STAFF MODAL
     ========================================================= */

  function openMakeStaffModal(user: AdminUser) {
    setStaffTargetUser(user);

    setStaffForm({
      username: user.username || user.name || '',
      email: user.email || '',
      phone: user.phone || '',
      password: '',
      posPassword: '',
      confirmPosPassword: '',
      permissions: user.permissions || [],
    });

    setStaffModalMode('promote');
  }

  /* =========================================================
     OPEN CREATE STAFF MODAL
     ========================================================= */

  function openCreateStaffModal() {
    setStaffTargetUser(null);
    setStaffForm(emptyStaffForm);
    setStaffModalMode('create');
  }

  /* =========================================================
     CLOSE STAFF MODAL
     ========================================================= */

  function closeStaffModal() {
    if (savingStaff) return;

    setStaffModalMode(null);
    setStaffTargetUser(null);
    setStaffForm(emptyStaffForm);
  }

  /* =========================================================
     STAFF FORM UPDATE
     ========================================================= */

  function updateStaffForm(field: keyof StaffForm, value: string) {
    setStaffForm(prev => ({
      ...prev,
      [field]: value,
    }));
  }

  /* =========================================================
     STAFF PERMISSION TOGGLE
     ========================================================= */

  function toggleStaffPermission(permission: string) {
    setStaffForm(prev => {
      if (prev.permissions.includes(permission)) {
        return {
          ...prev,
          permissions: prev.permissions.filter(item => item !== permission),
        };
      }

      return {
        ...prev,
        permissions: [...prev.permissions, permission],
      };
    });
  }

  /* =========================================================
     SAVE STAFF
     ========================================================= */

  async function saveStaff() {
    if (!token) return;

    const username = staffForm.username.trim();
    const email = staffForm.email.trim();
    const phone = staffForm.phone.trim();
    const posPassword = staffForm.posPassword;
    const confirmPosPassword = staffForm.confirmPosPassword;

    if (!username) {
      alert('Username is required.');
      return;
    }

    if (!email) {
      alert('Email is required.');
      return;
    }

    if (!phone) {
      alert('Phone number is required.');
      return;
    }

    if (!posPassword) {
      alert('POS Password/PIN is required.');
      return;
    }

    if (posPassword.length < 4) {
      alert('POS Password/PIN must be at least 4 characters.');
      return;
    }

    if (posPassword !== confirmPosPassword) {
      alert('POS Password/PIN confirmation does not match.');
      return;
    }

    if (staffModalMode === 'create' && staffForm.password.length < 6) {
      alert('Backoffice password must be at least 6 characters.');
      return;
    }

    try {
      setSavingStaff(true);

      let updatedUser: AdminUser;

      /* =====================================================
         CREATE BRAND NEW STAFF
         ===================================================== */

      if (staffModalMode === 'create') {
        const response = await axios.post(
          `${API_BASE_URL}/users/staff`,
          {
            username,
            email,
            phone,
            password: staffForm.password,
            posPassword,
            permissions: staffForm.permissions,
          },
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }
        );

        updatedUser = response.data.user;

        setUsers(prev => [updatedUser, ...prev]);

        alert('Staff account created successfully.');
      } else if (staffModalMode === 'promote' && staffTargetUser) {
        /* =====================================================
         PROMOTE EXISTING USER TO STAFF
         ===================================================== */
        /* ---------------------------------------------
           1. Change role to staff
           --------------------------------------------- */

        const staffResponse = await axios.patch(
          `${API_BASE_URL}/users/${staffTargetUser._id}/make-staff`,
          {},
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }
        );

        updatedUser = staffResponse.data.user;

        /* ---------------------------------------------
           2. Set POS Password
           --------------------------------------------- */

        await axios.patch(
          `${API_BASE_URL}/users/${staffTargetUser._id}/pos-password`,
          {
            posPassword,
          },
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }
        );

        /* ---------------------------------------------
           3. Save selected permissions
           --------------------------------------------- */

        const permissionsResponse = await axios.patch(
          `${API_BASE_URL}/users/${staffTargetUser._id}/permissions`,
          {
            permissions: staffForm.permissions,
          },
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }
        );

        updatedUser = permissionsResponse.data.user;

        setUsers(prev =>
          prev.map(user => (user._id === updatedUser._id ? updatedUser : user))
        );

        alert('User promoted to staff successfully.');
      }

      closeStaffModal();
    } catch (error: any) {
      const message = error?.response?.data?.message || 'Failed to save staff account.';

      alert(message);
    } finally {
      setSavingStaff(false);
    }
  }

  /* =========================================================
     REMOVE STAFF
     ========================================================= */

  async function removeStaff(id: string) {
    if (!token) return;

    try {
      const response = await axios.patch(
        `${API_BASE_URL}/users/${id}/remove-staff`,
        {},
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      setUsers(prev => prev.map(user => (user._id === id ? response.data.user : user)));

      if (selectedUser?._id === id) {
        setSelectedUser(response.data.user);
        setSelectedPermissions([]);
      }
    } catch (error) {
      console.error(error);

      alert('Failed to remove staff role.');
    }
  }

  /* =========================================================
     DELETE USER
     ========================================================= */

  async function removeUser(id: string) {
    if (!token) return;

    const confirmed = window.confirm('Delete this user? This action cannot be undone.');

    if (!confirmed) return;

    try {
      await axios.delete(`${API_BASE_URL}/users/${id}`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      setUsers(prev => prev.filter(user => user._id !== id));

      if (selectedUser?._id === id) {
        setSelectedUser(null);
        setSelectedPermissions([]);
      }
    } catch (error) {
      console.error(error);

      alert('Failed to delete user.');
    }
  }

  /* =========================================================
     PERMISSION MANAGER
     ========================================================= */

  function openPermissionManager(user: AdminUser) {
    setSelectedUser(user);
    setSelectedPermissions(user.permissions || []);
  }

  function closePermissionManager() {
    if (savingPermissions) return;

    setSelectedUser(null);
    setSelectedPermissions([]);
  }

  function togglePermission(permission: string) {
    setSelectedPermissions(prev => {
      if (prev.includes(permission)) {
        return prev.filter(item => item !== permission);
      }

      return [...prev, permission];
    });
  }

  async function savePermissions() {
    if (!token || !selectedUser) return;

    try {
      setSavingPermissions(true);

      const response = await axios.patch(
        `${API_BASE_URL}/users/${selectedUser._id}/permissions`,
        {
          permissions: selectedPermissions,
        },
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const updatedUser = response.data.user;

      setUsers(prev =>
        prev.map(user => (user._id === updatedUser._id ? updatedUser : user))
      );

      setSelectedUser(null);
      setSelectedPermissions([]);
    } catch (error) {
      console.error('Failed to save permissions:', error);

      alert('Failed to save permissions.');
    } finally {
      setSavingPermissions(false);
    }
  }

  /* =========================================================
     FILTERING
     ========================================================= */

  const filteredUsers = useMemo(() => {
    const searchValue = search.toLowerCase().trim();

    return users.filter(user => {
      const displayName = (user.username || user.name || '').toLowerCase();

      const email = user.email.toLowerCase();

      const matchesSearch =
        displayName.includes(searchValue) ||
        email.includes(searchValue) ||
        user.role.toLowerCase().includes(searchValue);

      const matchesRole = roleFilter === 'all' || user.role === roleFilter;

      return matchesSearch && matchesRole;
    });
  }, [users, search, roleFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredUsers.length / ITEMS_PER_PAGE));

  const paginatedUsers = filteredUsers.slice(
    (page - 1) * ITEMS_PER_PAGE,
    page * ITEMS_PER_PAGE
  );

  function changePage(newPage: number) {
    if (newPage < 1 || newPage > totalPages) return;

    setPage(newPage);
  }

  function getDisplayName(user: AdminUser) {
    return user.username || user.name || 'Unnamed User';
  }

  function getPermissionCount(user: AdminUser) {
    if (user.role === 'admin') {
      return 'All permissions';
    }

    return `${user.permissions?.length || 0} permission${
      (user.permissions?.length || 0) === 1 ? '' : 's'
    }`;
  }

  if (loading) {
    return <div className="w-full py-10 text-center">Loading users…</div>;
  }

  if (loadingPermissions) {
    return <div className="w-full py-10 text-center">Loading permissions…</div>;
  }

  return (
    <div className="w-full space-y-6">
      {/* =====================================================
          HEADER
          ===================================================== */}

      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Users</h1>

          <p className="mt-1 text-sm text-gray-600">
            Manage users, staff, roles, and individual permissions.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={openCreateStaffModal}
            className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-blue-700"
          >
            + Create Staff
          </button>

          <div className="rounded-full bg-gray-900 px-4 py-2 text-sm font-medium text-white">
            {filteredUsers.length} User
            {filteredUsers.length === 1 ? '' : 's'}
          </div>
        </div>
      </div>

      {/* =====================================================
          SEARCH
          ===================================================== */}

      <div className="rounded-lg border bg-white p-4 shadow-sm">
        <div className="flex flex-col gap-4">
          <input
            type="text"
            placeholder="Search users by name, email, or role..."
            value={search}
            onChange={event => {
              setSearch(event.target.value);
              setPage(1);
            }}
            className="w-full rounded-md border px-4 py-2 outline-none focus:ring-2 focus:ring-gray-300 md:w-96"
          />

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setRoleFilter('all');
                setPage(1);
              }}
              className={`rounded-md px-4 py-2 text-sm font-medium ${
                roleFilter === 'all'
                  ? 'bg-gray-900 text-white'
                  : 'border bg-white text-gray-700 hover:bg-gray-50'
              }`}
            >
              All
            </button>

            <button
              type="button"
              onClick={() => {
                setRoleFilter('staff');
                setPage(1);
              }}
              className={`rounded-md px-4 py-2 text-sm font-medium ${
                roleFilter === 'staff'
                  ? 'bg-blue-600 text-white'
                  : 'border bg-white text-gray-700 hover:bg-gray-50'
              }`}
            >
              Staff
            </button>

            <button
              type="button"
              onClick={() => {
                setRoleFilter('user');
                setPage(1);
              }}
              className={`rounded-md px-4 py-2 text-sm font-medium ${
                roleFilter === 'user'
                  ? 'bg-gray-600 text-white'
                  : 'border bg-white text-gray-700 hover:bg-gray-50'
              }`}
            >
              Customers/Users
            </button>

            <button
              type="button"
              onClick={() => {
                setRoleFilter('admin');
                setPage(1);
              }}
              className={`rounded-md px-4 py-2 text-sm font-medium ${
                roleFilter === 'admin'
                  ? 'bg-green-600 text-white'
                  : 'border bg-white text-gray-700 hover:bg-gray-50'
              }`}
            >
              Admins
            </button>
          </div>
        </div>
      </div>

      {/* =====================================================
          USERS TABLE
          ===================================================== */}

      <div className="overflow-x-auto rounded-lg border bg-white shadow-sm">
        <table className="w-full min-w-[900px] border-collapse">
          <thead>
            <tr className="border-b bg-gray-100 text-left">
              <th className="p-4">User</th>
              <th className="p-4">Email</th>
              <th className="p-4">Role</th>
              <th className="p-4">Permissions</th>
              <th className="p-4">Actions</th>
            </tr>
          </thead>

          <tbody>
            {paginatedUsers.length === 0 ? (
              <tr>
                <td colSpan={5} className="p-8 text-center text-gray-500">
                  No users found.
                </td>
              </tr>
            ) : (
              paginatedUsers.map(user => (
                <tr key={user._id} className="border-b last:border-b-0">
                  <td className="p-4 font-medium text-gray-900">
                    {getDisplayName(user)}
                  </td>

                  <td className="p-4 break-all text-gray-700">{user.email}</td>

                  <td className="p-4">
                    <span
                      className={`inline-flex rounded-full px-3 py-1 text-sm font-medium ${
                        user.role === 'admin'
                          ? 'bg-green-100 text-green-700'
                          : user.role === 'staff'
                            ? 'bg-blue-100 text-blue-700'
                            : 'bg-gray-200 text-gray-800'
                      }`}
                    >
                      {user.role === 'admin'
                        ? 'Admin'
                        : user.role === 'staff'
                          ? 'Staff'
                          : 'Customer/User'}
                    </span>
                  </td>

                  <td className="p-4 text-sm text-gray-700">
                    {getPermissionCount(user)}
                  </td>

                  <td className="p-4">
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => openPermissionManager(user)}
                        className="rounded bg-blue-600 px-3 py-1 text-sm text-white hover:bg-blue-700"
                      >
                        Permissions
                      </button>

                      {user.role === 'user' && (
                        <>
                          <button
                            type="button"
                            onClick={() => openMakeStaffModal(user)}
                            className="rounded bg-blue-600 px-3 py-1 text-sm text-white hover:bg-blue-700"
                          >
                            Make Staff
                          </button>

                          <button
                            type="button"
                            onClick={() => promote(user._id)}
                            className="rounded bg-teal-600 px-3 py-1 text-sm text-white hover:bg-teal-700"
                          >
                            Make Admin
                          </button>
                        </>
                      )}

                      {user.role === 'staff' && (
                        <>
                          <button
                            type="button"
                            onClick={() => removeStaff(user._id)}
                            className="rounded bg-yellow-500 px-3 py-1 text-sm text-white hover:bg-yellow-600"
                          >
                            Remove Staff
                          </button>

                          <button
                            type="button"
                            onClick={() => promote(user._id)}
                            className="rounded bg-teal-600 px-3 py-1 text-sm text-white hover:bg-teal-700"
                          >
                            Make Admin
                          </button>
                        </>
                      )}

                      {user.role === 'admin' && (
                        <button
                          type="button"
                          onClick={() => demote(user._id)}
                          className="rounded bg-yellow-500 px-3 py-1 text-sm text-white hover:bg-yellow-600"
                        >
                          Remove Admin
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => removeUser(user._id)}
                        className="rounded border border-red-300 bg-red-50 px-3 py-1 text-sm text-red-700 hover:bg-red-100"
                      >
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* =====================================================
          PAGINATION
          ===================================================== */}

      {totalPages > 1 && (
        <div className="flex flex-wrap justify-center gap-2">
          <button
            type="button"
            onClick={() => changePage(page - 1)}
            disabled={page === 1}
            className="rounded border px-3 py-1 disabled:opacity-40"
          >
            Prev
          </button>

          {Array.from({
            length: totalPages,
          }).map((_, index) => {
            const pageNumber = index + 1;

            return (
              <button
                key={pageNumber}
                type="button"
                onClick={() => changePage(pageNumber)}
                className={`rounded border px-3 py-1 ${
                  page === pageNumber ? 'bg-gray-900 text-white' : ''
                }`}
              >
                {pageNumber}
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => changePage(page + 1)}
            disabled={page === totalPages}
            className="rounded border px-3 py-1 disabled:opacity-40"
          >
            Next
          </button>
        </div>
      )}

      {/* =====================================================
          STAFF CREATE / PROMOTE MODAL
          ===================================================== */}

      {staffModalMode && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="flex max-h-[85vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl">
            {/* HEADER */}

            <div className="flex shrink-0 items-center justify-between border-b bg-white p-5">
              <div>
                <h2 className="text-xl font-bold text-gray-900">
                  {staffModalMode === 'create'
                    ? 'Create Staff Account'
                    : 'Set Up Staff Account'}
                </h2>

                <p className="mt-1 text-sm text-gray-600">
                  {staffModalMode === 'create'
                    ? 'Create a staff account with Backoffice access and POS access.'
                    : `Configure POS access for ${staffForm.username || 'this user'}.`}
                </p>
              </div>

              <button
                type="button"
                onClick={closeStaffModal}
                disabled={savingStaff}
                className="rounded px-3 py-1 text-2xl text-gray-500 hover:bg-gray-100 disabled:opacity-40"
              >
                ×
              </button>
            </div>

            {/* USER DETAILS */}

            <div className="min-h-0 flex-1 overflow-y-auto space-y-5 p-5">
              <div className="rounded-lg border bg-gray-50 p-4">
                <h3 className="mb-4 font-semibold text-gray-900">Staff Details</h3>

                <div className="grid gap-4 md:grid-cols-2">
                  {/* USERNAME */}

                  <div>
                    <label className="mb-1 block text-sm font-medium text-gray-700">
                      Username
                    </label>

                    <input
                      type="text"
                      value={staffForm.username}
                      onChange={event => updateStaffForm('username', event.target.value)}
                      disabled={staffModalMode === 'promote' || savingStaff}
                      className="w-full rounded-md border px-3 py-2 outline-none focus:ring-2 focus:ring-blue-300 disabled:bg-gray-100"
                      placeholder="Username"
                    />
                  </div>

                  {/* EMAIL */}

                  <div>
                    <label className="mb-1 block text-sm font-medium text-gray-700">
                      Email
                    </label>

                    <input
                      type="email"
                      value={staffForm.email}
                      onChange={event => updateStaffForm('email', event.target.value)}
                      disabled={staffModalMode === 'promote' || savingStaff}
                      className="w-full rounded-md border px-3 py-2 outline-none focus:ring-2 focus:ring-blue-300 disabled:bg-gray-100"
                      placeholder="staff@example.com"
                    />
                  </div>

                  {/* PHONE */}

                  <div>
                    <label className="mb-1 block text-sm font-medium text-gray-700">
                      Phone
                    </label>

                    <input
                      type="text"
                      value={staffForm.phone}
                      onChange={event => updateStaffForm('phone', event.target.value)}
                      disabled={staffModalMode === 'promote' || savingStaff}
                      className="w-full rounded-md border px-3 py-2 outline-none focus:ring-2 focus:ring-blue-300 disabled:bg-gray-100"
                      placeholder="+254..."
                    />
                  </div>

                  {/* BACKOFFICE PASSWORD */}

                  {staffModalMode === 'create' && (
                    <div>
                      <label className="mb-1 block text-sm font-medium text-gray-700">
                        Backoffice Password
                      </label>

                      <input
                        type="password"
                        value={staffForm.password}
                        onChange={event =>
                          updateStaffForm('password', event.target.value)
                        }
                        disabled={savingStaff}
                        className="w-full rounded-md border px-3 py-2 outline-none focus:ring-2 focus:ring-blue-300 disabled:bg-gray-100"
                        placeholder="Minimum 6 characters"
                      />

                      <p className="mt-1 text-xs text-gray-500">
                        This is the normal password used to access the Backoffice.
                      </p>
                    </div>
                  )}
                </div>

                {staffModalMode === 'promote' && (
                  <div className="mt-4 rounded-md border border-blue-200 bg-blue-50 p-3 text-sm text-blue-800">
                    This user's existing Backoffice password will remain unchanged. Only
                    the staff role, POS PIN, and selected permissions will be updated.
                  </div>
                )}
              </div>

              {/* POS ACCESS */}

              <div className="rounded-lg border border-blue-200 bg-blue-50 p-4">
                <h3 className="font-semibold text-gray-900">POS Access</h3>

                <p className="mt-1 text-sm text-gray-600">
                  This PIN is separate from the normal Backoffice password. The cashier
                  will use it to authenticate at the POS.
                </p>

                <div className="mt-4 grid gap-4 md:grid-cols-2">
                  {/* POS PIN */}

                  <div>
                    <label className="mb-1 block text-sm font-medium text-gray-700">
                      POS Password / PIN
                    </label>

                    <input
                      type="password"
                      value={staffForm.posPassword}
                      onChange={event =>
                        updateStaffForm('posPassword', event.target.value)
                      }
                      disabled={savingStaff}
                      minLength={4}
                      maxLength={20}
                      className="w-full rounded-md border bg-white px-3 py-2 tracking-widest outline-none focus:ring-2 focus:ring-blue-300"
                      placeholder="Minimum 4 characters"
                    />

                    <p className="mt-1 text-xs text-gray-500">
                      Can be a 4-digit PIN or a longer POS password.
                    </p>
                  </div>

                  {/* CONFIRM POS PIN */}

                  <div>
                    <label className="mb-1 block text-sm font-medium text-gray-700">
                      Confirm POS Password / PIN
                    </label>

                    <input
                      type="password"
                      value={staffForm.confirmPosPassword}
                      onChange={event =>
                        updateStaffForm('confirmPosPassword', event.target.value)
                      }
                      disabled={savingStaff}
                      minLength={4}
                      maxLength={20}
                      className="w-full rounded-md border bg-white px-3 py-2 tracking-widest outline-none focus:ring-2 focus:ring-blue-300"
                      placeholder="Re-enter PIN"
                    />
                  </div>
                </div>
              </div>

              {/* PERMISSIONS */}

              <div className="rounded-lg border">
                <div className="border-b bg-gray-50 px-4 py-3">
                  <h3 className="font-semibold text-gray-900">Staff Permissions</h3>

                  <p className="mt-1 text-xs text-gray-500">
                    Select the permissions this staff member should have.
                  </p>
                </div>

                <div className="space-y-5 p-4">
                  {Object.entries(permissionCatalog).map(([groupName, permissions]) => (
                    <div key={groupName} className="rounded-lg border">
                      <div className="border-b bg-gray-50 px-4 py-3">
                        <h4 className="font-semibold text-gray-900">
                          {groupName
                            .replace(/_/g, ' ')
                            .replace(/\b\w/g, letter => letter.toUpperCase())}
                        </h4>
                      </div>

                      <div className="grid gap-3 p-4 md:grid-cols-2">
                        {Object.entries(permissions).map(([actionName, permission]) => {
                          const checked = staffForm.permissions.includes(permission);

                          return (
                            <label
                              key={permission}
                              className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition ${
                                checked
                                  ? 'border-blue-400 bg-blue-50'
                                  : 'border-gray-200 hover:bg-gray-50'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleStaffPermission(permission)}
                                disabled={savingStaff}
                                className="mt-1 h-4 w-4"
                              />

                              <span>
                                <span className="block font-medium text-gray-900">
                                  {actionName
                                    .replace(/_/g, ' ')
                                    .replace(/\b\w/g, letter => letter.toUpperCase())}
                                </span>

                                <span className="mt-1 block text-xs text-gray-500">
                                  {permission}
                                </span>
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* FOOTER */}

            <div className="flex shrink-0 justify-end gap-3 border-t bg-white p-5">
              {' '}
              <button
                type="button"
                onClick={closeStaffModal}
                disabled={savingStaff}
                className="rounded border px-5 py-2 hover:bg-gray-50 disabled:opacity-40"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={saveStaff}
                disabled={savingStaff}
                className="rounded bg-blue-600 px-5 py-2 font-medium text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {savingStaff
                  ? 'Saving...'
                  : staffModalMode === 'create'
                    ? 'Create Staff'
                    : 'Make Staff'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================
          PERMISSION MODAL
          ===================================================== */}

      {selectedUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl bg-white shadow-xl">
            {/* MODAL HEADER */}

            <div className="flex shrink-0 items-center justify-between border-b bg-white p-5">
              <div>
                <h2 className="text-xl font-bold text-gray-900">Manage Permissions</h2>

                <p className="mt-1 text-sm text-gray-600">
                  {getDisplayName(selectedUser)} — {selectedUser.email}
                </p>
              </div>

              <button
                type="button"
                onClick={closePermissionManager}
                disabled={savingPermissions}
                className="rounded px-3 py-1 text-xl text-gray-500 hover:bg-gray-100 disabled:opacity-40"
              >
                ×
              </button>
            </div>

            {/* ADMIN NOTICE */}

            {selectedUser.role === 'admin' && (
              <div className="m-5 rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-800">
                This user is an administrator and automatically has access to all
                permissions.
              </div>
            )}

            {/* PERMISSION GROUPS */}

            <div className="min-h-0 flex-1 overflow-y-auto space-y-5 p-5">
              {Object.entries(permissionCatalog).map(([groupName, permissions]) => (
                <div key={groupName} className="rounded-lg border">
                  <div className="border-b bg-gray-50 px-4 py-3">
                    <h3 className="font-semibold text-gray-900">
                      {groupName
                        .replace(/_/g, ' ')
                        .replace(/\b\w/g, letter => letter.toUpperCase())}
                    </h3>
                  </div>

                  <div className="grid gap-3 p-4 md:grid-cols-2">
                    {Object.entries(permissions).map(([actionName, permission]) => {
                      const checked = selectedPermissions.includes(permission);

                      return (
                        <label
                          key={permission}
                          className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition ${
                            checked
                              ? 'border-blue-400 bg-blue-50'
                              : 'border-gray-200 hover:bg-gray-50'
                          } ${
                            selectedUser.role === 'admin'
                              ? 'cursor-default opacity-70'
                              : ''
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={selectedUser.role === 'admin' ? true : checked}
                            disabled={selectedUser.role === 'admin'}
                            onChange={() => togglePermission(permission)}
                            className="mt-1 h-4 w-4"
                          />

                          <span>
                            <span className="block font-medium text-gray-900">
                              {actionName
                                .replace(/_/g, ' ')
                                .replace(/\b\w/g, letter => letter.toUpperCase())}
                            </span>

                            <span className="mt-1 block text-xs text-gray-500">
                              {permission}
                            </span>
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            {/* MODAL FOOTER */}

            <div className="flex shrink-0 justify-end gap-3 border-t bg-white p-5">
              <button
                type="button"
                onClick={closePermissionManager}
                disabled={savingPermissions}
                className="rounded border px-4 py-2 hover:bg-gray-50 disabled:opacity-40"
              >
                Close
              </button>

              {selectedUser.role !== 'admin' && (
                <button
                  type="button"
                  onClick={savePermissions}
                  disabled={savingPermissions}
                  className="rounded bg-blue-600 px-5 py-2 font-medium text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {savingPermissions ? 'Saving...' : 'Save Permissions'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
