import axios, { AxiosInstance, AxiosRequestConfig, AxiosResponse } from 'axios';

// API Configuration
const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';
const API_VERSION = '/api/v1';

// Token storage keys
const TOKEN_KEY = 'velorize_access_token';
const USER_KEY = 'velorize_user';

// Types for authentication
export interface User {
  id: number;
  email: string;
  username: string;
  first_name: string;
  last_name: string;
  full_name: string;
  role: 'admin' | 'sop_leader' | 'viewer';
  is_active: boolean;
  is_verified: boolean;
  created_at: string;
  updated_at: string;
}

export interface LoginCredentials {
  username: string;
  password: string;
}

export interface AuthResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
  user: User;
}

export interface ApiError {
  detail: string;
  status_code?: number;
}

// Create axios instance
const createApiClient = (): AxiosInstance => {
  const client = axios.create({
    baseURL: `${API_BASE_URL}${API_VERSION}`,
    timeout: 10000,
    headers: {
      'Content-Type': 'application/json',
    },
  });

  // Request interceptor to add auth token
  client.interceptors.request.use(
    (config) => {
      if (typeof window !== 'undefined') {
        const token = localStorage.getItem(TOKEN_KEY);
        if (token) {
          config.headers.Authorization = `Bearer ${token}`;
        }
      }
      return config;
    },
    (error) => Promise.reject(error)
  );

  // Response interceptor with token refresh
  let isRefreshing = false;
  let refreshSubscribers: ((token: string) => void)[] = [];

  const onRefreshed = (token: string) => {
    refreshSubscribers.forEach((cb) => cb(token));
    refreshSubscribers = [];
  };

  client.interceptors.response.use(
    (response) => response,
    async (error) => {
      const originalRequest = error.config;

      if (error.response?.status === 401 && !originalRequest._retry) {
        // Don't retry refresh or login requests
        if (originalRequest.url?.includes('/auth/')) {
          if (typeof window !== 'undefined') {
            localStorage.removeItem(TOKEN_KEY);
            localStorage.removeItem(USER_KEY);
            window.location.href = '/login';
          }
          return Promise.reject(error);
        }

        if (isRefreshing) {
          // Queue requests while refresh is in progress
          return new Promise((resolve) => {
            refreshSubscribers.push((token: string) => {
              originalRequest.headers.Authorization = `Bearer ${token}`;
              resolve(client(originalRequest));
            });
          });
        }

        originalRequest._retry = true;
        isRefreshing = true;

        try {
          const response = await client.post('/auth/refresh');
          const { access_token } = response.data;
          localStorage.setItem(TOKEN_KEY, access_token);
          originalRequest.headers.Authorization = `Bearer ${access_token}`;
          onRefreshed(access_token);
          return client(originalRequest);
        } catch (refreshError) {
          // Refresh failed — log out
          if (typeof window !== 'undefined') {
            localStorage.removeItem(TOKEN_KEY);
            localStorage.removeItem(USER_KEY);
            window.location.href = '/login';
          }
          return Promise.reject(refreshError);
        } finally {
          isRefreshing = false;
        }
      }
      return Promise.reject(error);
    }
  );

  return client;
};

export const apiClient = createApiClient();

// Auth utilities
export const authUtils = {
  setToken: (token: string) => {
    if (typeof window !== 'undefined') {
      localStorage.setItem(TOKEN_KEY, token);
    }
  },

  getToken: (): string | null => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem(TOKEN_KEY);
    }
    return null;
  },

  removeToken: () => {
    if (typeof window !== 'undefined') {
      localStorage.removeItem(TOKEN_KEY);
    }
  },

  setUser: (user: User) => {
    if (typeof window !== 'undefined') {
      localStorage.setItem(USER_KEY, JSON.stringify(user));
    }
  },

  getUser: (): User | null => {
    if (typeof window !== 'undefined') {
      const userData = localStorage.getItem(USER_KEY);
      return userData ? JSON.parse(userData) : null;
    }
    return null;
  },

  removeUser: () => {
    if (typeof window !== 'undefined') {
      localStorage.removeItem(USER_KEY);
    }
  },

  isAuthenticated: (): boolean => {
    return !!authUtils.getToken();
  },

  logout: () => {
    authUtils.removeToken();
    authUtils.removeUser();
    if (typeof window !== 'undefined') {
      window.location.href = '/login';
    }
  },
};

// API methods
export const authApi = {
  login: async (credentials: LoginCredentials): Promise<AuthResponse> => {
    const response = await apiClient.post<AuthResponse>('/auth/login/json', credentials);
    
    // Store token and user data
    authUtils.setToken(response.data.access_token);
    authUtils.setUser(response.data.user);
    
    return response.data;
  },

  logout: () => {
    authUtils.logout();
  },

  getCurrentUser: async (): Promise<User> => {
    const response = await apiClient.get<User>('/auth/me');
    authUtils.setUser(response.data);
    return response.data;
  },

  refreshToken: async (): Promise<AuthResponse> => {
    const response = await apiClient.post<AuthResponse>('/auth/refresh');
    authUtils.setToken(response.data.access_token);
    authUtils.setUser(response.data.user);
    return response.data;
  },
};

// Health check
export const healthApi = {
  checkStatus: async () => {
    const response = await apiClient.get('/status');
    return response.data;
  },
  checkHealth: async () => {
    const response = await apiClient.get('/', { baseURL: API_BASE_URL });
    return response.data;
  },
};

// ──────────────────────────────────────────────
// V3.1 Planning Computation Endpoints
// ──────────────────────────────────────────────

import type {
  ForecastRecord,
  ForecastGenerateRequest,
  ForecastWorkingRecord,
  ForecastWorkingBulkUpdateItem,
  ForecastWorkingGenerateRequest,
  CoverageStatusItem,
  CoverageWeeklyView,
  OrderRecommendationItem,
  ExpiryAlertItem,
  RMRequirementItem,
  DemandVolatilityFGItem,
  DemandVolatilityRMItem,
  ProductMarginItem,
  AOPVarianceItem,
  DashboardKPIs,
  DailySalesTrendItem,
  YOYComparisonItem,
  ParetoSKUs,
  SafetyStockItem,
  SafetyStockSaveResponse,
  FinishedGood,
  RawMaterial,
  Supplier,
  RMSupplier,
  BOMLine,
  SalesHistoryRecord,
  InventoryBatch,
  PurchaseOrder,
  DemandEvent,
  DemandProfile,
  PlanningParameter,
  AOPTarget,
  StorageLocation,
  ConsumptionApproval,
  InventoryTransaction,
  ExecutiveFinancialKPIs,
  RevenueKPIs,
  MonthlyRevenueTrendItem,
  CategoryPerformanceItem,
  ABCProductItem,
  DisposalTrendItem,
} from '@/types/planning';

export const planningApi = {
  generateForecast: async (data: ForecastGenerateRequest): Promise<ForecastRecord[]> => {
    const response = await apiClient.post('/planning/forecast/generate', data);
    return response.data;
  },
  getBomExplosion: async (params?: { fg_id?: number; weeks?: number }): Promise<RMRequirementItem[]> => {
    const response = await apiClient.get('/planning/bom-explosion', { params });
    return response.data;
  },
  getNetRequirements: async (params?: { rm_id?: number; weeks?: number }): Promise<RMRequirementItem[]> => {
    const response = await apiClient.get('/planning/net-requirements', { params });
    return response.data;
  },
  getCoverage: async (params?: { rm_id?: number }): Promise<CoverageStatusItem[]> => {
    const response = await apiClient.get('/planning/coverage', { params });
    return response.data;
  },
  getOrderRecommendations: async (params?: { rm_id?: number; weeks?: number }): Promise<OrderRecommendationItem[]> => {
    const response = await apiClient.get('/planning/order-recommendations', { params });
    return response.data;
  },
  getExpiryRisks: async (params?: { horizon_days?: number }): Promise<ExpiryAlertItem[]> => {
    const response = await apiClient.get('/planning/expiry-risks', { params });
    return response.data;
  },
  getFgVolatility: async (params?: { fg_id?: number; lookback_weeks?: number }): Promise<DemandVolatilityFGItem[]> => {
    const response = await apiClient.get('/planning/volatility/fg', { params });
    return response.data;
  },
  getRmVolatility: async (params?: { lookback_weeks?: number }): Promise<DemandVolatilityRMItem[]> => {
    const response = await apiClient.get('/planning/volatility/rm', { params });
    return response.data;
  },
  getMargins: async (params?: { fg_id?: number }): Promise<ProductMarginItem[]> => {
    const response = await apiClient.get('/planning/margins', { params });
    return response.data;
  },
  getAopVariance: async (params?: { fg_id?: number; fiscal_year?: number }): Promise<AOPVarianceItem[]> => {
    const response = await apiClient.get('/planning/aop-variance', { params });
    return response.data;
  },

  // Coverage weekly
  getCoverageWeekly: async (params?: { weeks?: number }): Promise<CoverageWeeklyView[]> => {
    const response = await apiClient.get('/planning/coverage/weekly', { params });
    return response.data;
  },

  // Dashboard
  getDashboardKpis: async (params?: { date?: string }): Promise<DashboardKPIs> => {
    const response = await apiClient.get('/planning/dashboard-kpis', { params });
    return response.data;
  },
  getDailySalesTrend: async (params: { start_date: string; end_date: string; fg_id?: number }): Promise<DailySalesTrendItem[]> => {
    const response = await apiClient.get('/planning/daily-sales-trend', { params });
    return response.data;
  },
  getYoyComparison: async (params: { start_date: string; end_date: string; fg_id?: number }): Promise<YOYComparisonItem[]> => {
    const response = await apiClient.get('/planning/yoy-comparison', { params });
    return response.data;
  },
  getParetoSkus: async (): Promise<ParetoSKUs> => {
    const response = await apiClient.get('/planning/pareto-skus');
    return response.data;
  },

  // Safety Stock
  getSafetyStock: async (params?: { rm_id?: number }): Promise<SafetyStockItem[]> => {
    const response = await apiClient.get('/planning/safety-stock', { params });
    return response.data;
  },
  saveSafetyStock: async (data: { items: { rm_id: number; safety_stock_qty: number; notes?: string | null }[] }): Promise<SafetyStockSaveResponse> => {
    const response = await apiClient.put('/planning/safety-stock/save', data);
    return response.data;
  },

  // Working Forecast (editable layer)
  getWorkingForecast: async (params?: { fg_id?: number; weeks?: number }): Promise<ForecastWorkingRecord[]> => {
    const response = await apiClient.get('/planning/forecast/working', { params });
    return response.data;
  },
  bulkUpdateWorkingForecast: async (items: ForecastWorkingBulkUpdateItem[]): Promise<ForecastWorkingRecord[]> => {
    const response = await apiClient.put('/planning/forecast/working/bulk', { items });
    return response.data;
  },
  generateOverwriteWorkingForecast: async (data: ForecastWorkingGenerateRequest): Promise<ForecastWorkingRecord[]> => {
    const response = await apiClient.post('/planning/forecast/working/generate-overwrite', data);
    return response.data;
  },

  // Executive Dashboard
  getExecutiveFinancialKpis: async (): Promise<ExecutiveFinancialKPIs> => {
    const response = await apiClient.get('/planning/executive-financial-kpis');
    return response.data;
  },
  getExecutiveRevenueKpis: async (): Promise<RevenueKPIs> => {
    const response = await apiClient.get('/planning/executive-revenue-kpis');
    return response.data;
  },
  getMonthlyRevenueTrend: async (params?: { fiscal_year?: number }): Promise<MonthlyRevenueTrendItem[]> => {
    const response = await apiClient.get('/planning/monthly-revenue-trend', { params });
    return response.data;
  },
  getSalesByCategory: async (): Promise<CategoryPerformanceItem[]> => {
    const response = await apiClient.get('/planning/sales-by-category');
    return response.data;
  },
  getAbcPerformance: async (): Promise<ABCProductItem[]> => {
    const response = await apiClient.get('/planning/abc-performance');
    return response.data;
  },
  getDisposalTrend: async (params?: { months?: number }): Promise<DisposalTrendItem[]> => {
    const response = await apiClient.get('/planning/disposal-trend', { params });
    return response.data;
  },
};

// ──────────────────────────────────────────────
// V3.1 Master Data CRUD Endpoints
// ──────────────────────────────────────────────

export const finishedGoodsApi = {
  list: async (params?: { skip?: number; limit?: number; category?: string }): Promise<FinishedGood[]> => {
    const response = await apiClient.get('/finished-goods/', { params });
    return response.data;
  },
  get: async (id: number): Promise<FinishedGood> => {
    const response = await apiClient.get(`/finished-goods/${id}`);
    return response.data;
  },
  create: async (data: Partial<FinishedGood>) => {
    const response = await apiClient.post('/finished-goods/', data);
    return response.data;
  },
  update: async (id: number, data: Partial<FinishedGood>) => {
    const response = await apiClient.put(`/finished-goods/${id}`, data);
    return response.data;
  },
  delete: async (id: number) => {
    const response = await apiClient.delete(`/finished-goods/${id}`);
    return response.data;
  },
};

export const rawMaterialsApi = {
  list: async (params?: { skip?: number; limit?: number; category?: string }): Promise<RawMaterial[]> => {
    const response = await apiClient.get('/raw-materials/', { params });
    return response.data;
  },
  get: async (id: number): Promise<RawMaterial> => {
    const response = await apiClient.get(`/raw-materials/${id}`);
    return response.data;
  },
  create: async (data: Partial<RawMaterial>) => {
    const response = await apiClient.post('/raw-materials/', data);
    return response.data;
  },
  update: async (id: number, data: Partial<RawMaterial>) => {
    const response = await apiClient.put(`/raw-materials/${id}`, data);
    return response.data;
  },
  delete: async (id: number) => {
    const response = await apiClient.delete(`/raw-materials/${id}`);
    return response.data;
  },
};

export const suppliersApi = {
  list: async (params?: { skip?: number; limit?: number }): Promise<Supplier[]> => {
    const response = await apiClient.get('/suppliers/', { params });
    return response.data;
  },
  get: async (id: number): Promise<Supplier> => {
    const response = await apiClient.get(`/suppliers/${id}`);
    return response.data;
  },
  create: async (data: Partial<Supplier>) => {
    const response = await apiClient.post('/suppliers/', data);
    return response.data;
  },
  update: async (id: number, data: Partial<Supplier>) => {
    const response = await apiClient.put(`/suppliers/${id}`, data);
    return response.data;
  },
  delete: async (id: number) => {
    const response = await apiClient.delete(`/suppliers/${id}`);
    return response.data;
  },
};

export const rmSuppliersApi = {
  list: async (params?: { rm_id?: number; supplier_id?: number }): Promise<RMSupplier[]> => {
    const response = await apiClient.get('/rm-suppliers/', { params });
    return response.data;
  },
  create: async (data: Partial<RMSupplier>) => {
    const response = await apiClient.post('/rm-suppliers/', data);
    return response.data;
  },
  update: async (id: number, data: Partial<RMSupplier>) => {
    const response = await apiClient.put(`/rm-suppliers/${id}`, data);
    return response.data;
  },
  delete: async (id: number) => {
    const response = await apiClient.delete(`/rm-suppliers/${id}`);
    return response.data;
  },
};

export const bomApi = {
  list: async (params?: { fg_id?: number }): Promise<BOMLine[]> => {
    const response = await apiClient.get('/bom/', { params });
    return response.data;
  },
  create: async (data: Partial<BOMLine>) => {
    const response = await apiClient.post('/bom/', data);
    return response.data;
  },
  update: async (id: number, data: Partial<BOMLine>) => {
    const response = await apiClient.put(`/bom/${id}`, data);
    return response.data;
  },
  delete: async (id: number) => {
    const response = await apiClient.delete(`/bom/${id}`);
    return response.data;
  },
};

export const salesHistoryApi = {
  list: async (params?: { fg_id?: number; start_date?: string; end_date?: string }): Promise<SalesHistoryRecord[]> => {
    const response = await apiClient.get('/sales-history/', { params });
    return response.data;
  },
  create: async (data: Partial<SalesHistoryRecord>) => {
    const response = await apiClient.post('/sales-history/', data);
    return response.data;
  },
  update: async (id: number, data: Partial<SalesHistoryRecord>) => {
    const response = await apiClient.put(`/sales-history/${id}`, data);
    return response.data;
  },
  bulkCreate: async (data: Partial<SalesHistoryRecord>[]) => {
    const response = await apiClient.post('/sales-history/bulk', data);
    return response.data;
  },
  uploadCSV: async (file: File): Promise<{ inserted: number; updated: number; errors: string[] }> => {
    const formData = new FormData();
    formData.append('file', file);
    const response = await apiClient.post('/sales-history/upload-csv', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return response.data;
  },
  approveConsumption: async (id: number, data?: { notes?: string }): Promise<ConsumptionApproval> => {
    const response = await apiClient.post(`/sales-history/${id}/approve-consumption`, data || {});
    return response.data;
  },
  rejectConsumption: async (id: number, data?: { notes?: string }): Promise<ConsumptionApproval> => {
    const response = await apiClient.post(`/sales-history/${id}/reject-consumption`, data || {});
    return response.data;
  },
  getPendingApprovals: async (): Promise<ConsumptionApproval[]> => {
    const response = await apiClient.get('/sales-history/pending-approvals');
    return response.data;
  },
  getConsumptionLog: async (params?: { limit?: number }): Promise<InventoryTransaction[]> => {
    const response = await apiClient.get('/sales-history/consumption-log', { params });
    return response.data;
  },
};

export const inventoryApi = {
  list: async (params?: { rm_id?: number; stock_category?: string }): Promise<InventoryBatch[]> => {
    const response = await apiClient.get('/inventory/', { params });
    return response.data;
  },
  receive: async (data: Partial<InventoryBatch>) => {
    const response = await apiClient.post('/inventory/', data);
    return response.data;
  },
  adjust: async (id: number, data: Partial<InventoryBatch>) => {
    const response = await apiClient.put(`/inventory/${id}`, data);
    return response.data;
  },
  move: async (id: number, data: { target_category: string; quantity: number; target_location?: string; reason?: string }) => {
    const response = await apiClient.post(`/inventory/${id}/move`, data);
    return response.data;
  },
};

export const purchaseOrdersApi = {
  list: async (params?: { status?: string; supplier_id?: number }): Promise<PurchaseOrder[]> => {
    const response = await apiClient.get('/purchase-orders/', { params });
    return response.data;
  },
  get: async (id: number): Promise<PurchaseOrder> => {
    const response = await apiClient.get(`/purchase-orders/${id}`);
    return response.data;
  },
  create: async (data: any) => {
    const response = await apiClient.post('/purchase-orders/', data);
    return response.data;
  },
  update: async (id: number, data: any) => {
    const response = await apiClient.put(`/purchase-orders/${id}`, data);
    return response.data;
  },
  submit: async (id: number) => {
    const response = await apiClient.post(`/purchase-orders/${id}/submit`);
    return response.data;
  },
  confirm: async (id: number) => {
    const response = await apiClient.post(`/purchase-orders/${id}/confirm`);
    return response.data;
  },
  receive: async (id: number, data: any) => {
    const response = await apiClient.post(`/purchase-orders/${id}/receive`, data);
    return response.data;
  },
  close: async (id: number, data?: { notes?: string }) => {
    const response = await apiClient.post(`/purchase-orders/${id}/close`, data || {});
    return response.data;
  },
  recordShortage: async (poId: number, lineId: number, data: { shortage_qty: number; shortage_reason: string; shortage_notes?: string }) => {
    const response = await apiClient.put(`/purchase-orders/${poId}/lines/${lineId}/shortage`, data);
    return response.data;
  },
  delete: async (id: number) => {
    const response = await apiClient.delete(`/purchase-orders/${id}`);
    return response.data;
  },
};

export const demandEventsApi = {
  list: async (params?: { skip?: number; limit?: number }): Promise<DemandEvent[]> => {
    const response = await apiClient.get('/demand-events/', { params });
    return response.data;
  },
  create: async (data: Partial<DemandEvent>) => {
    const response = await apiClient.post('/demand-events/', data);
    return response.data;
  },
  update: async (id: number, data: Partial<DemandEvent>) => {
    const response = await apiClient.put(`/demand-events/${id}`, data);
    return response.data;
  },
  delete: async (id: number) => {
    const response = await apiClient.delete(`/demand-events/${id}`);
    return response.data;
  },
};

export const demandProfilesApi = {
  list: async (): Promise<DemandProfile[]> => {
    const response = await apiClient.get('/demand-profiles/');
    return response.data;
  },
  create: async (data: Partial<DemandProfile>) => {
    const response = await apiClient.post('/demand-profiles/', data);
    return response.data;
  },
  update: async (id: number, data: Partial<DemandProfile>) => {
    const response = await apiClient.put(`/demand-profiles/${id}`, data);
    return response.data;
  },
  delete: async (id: number) => {
    const response = await apiClient.delete(`/demand-profiles/${id}`);
    return response.data;
  },
};

export const planningParametersApi = {
  list: async (params?: { scope_type?: string }): Promise<PlanningParameter[]> => {
    const response = await apiClient.get('/planning-parameters/', { params });
    return response.data;
  },
  create: async (data: Partial<PlanningParameter>) => {
    const response = await apiClient.post('/planning-parameters/', data);
    return response.data;
  },
  update: async (id: number, data: Partial<PlanningParameter>) => {
    const response = await apiClient.put(`/planning-parameters/${id}`, data);
    return response.data;
  },
  delete: async (id: number) => {
    const response = await apiClient.delete(`/planning-parameters/${id}`);
    return response.data;
  },
};

export const aopTargetsApi = {
  list: async (params?: { fg_id?: number; fiscal_year?: number }): Promise<AOPTarget[]> => {
    const response = await apiClient.get('/aop-targets/', { params });
    return response.data;
  },
  create: async (data: Partial<AOPTarget>) => {
    const response = await apiClient.post('/aop-targets/', data);
    return response.data;
  },
  update: async (id: number, data: Partial<AOPTarget>) => {
    const response = await apiClient.put(`/aop-targets/${id}`, data);
    return response.data;
  },
  delete: async (id: number) => {
    const response = await apiClient.delete(`/aop-targets/${id}`);
    return response.data;
  },
};

export const storageLocationsApi = {
  list: async (params?: { active_only?: boolean }): Promise<StorageLocation[]> => {
    const response = await apiClient.get('/storage-locations/', { params });
    return response.data;
  },
  create: async (data: Partial<StorageLocation>) => {
    const response = await apiClient.post('/storage-locations/', data);
    return response.data;
  },
  update: async (id: number, data: Partial<StorageLocation>) => {
    const response = await apiClient.put(`/storage-locations/${id}`, data);
    return response.data;
  },
  delete: async (id: number) => {
    const response = await apiClient.delete(`/storage-locations/${id}`);
    return response.data;
  },
};

// Users API (admin management)
export const usersApi = {
  list: async (): Promise<User[]> => {
    const response = await apiClient.get('/users/');
    return response.data;
  },
  get: async (id: number): Promise<User> => {
    const response = await apiClient.get(`/users/${id}`);
    return response.data;
  },
  create: async (data: any) => {
    const response = await apiClient.post('/users/', data);
    return response.data;
  },
  update: async (id: number, data: any) => {
    const response = await apiClient.put(`/users/${id}`, data);
    return response.data;
  },
  delete: async (id: number) => {
    const response = await apiClient.delete(`/users/${id}`);
    return response.data;
  },
  getMe: async (): Promise<User> => {
    const response = await apiClient.get('/users/me');
    return response.data;
  },
  updateMe: async (data: any) => {
    const response = await apiClient.put('/users/me', data);
    return response.data;
  },
};

export default apiClient;
