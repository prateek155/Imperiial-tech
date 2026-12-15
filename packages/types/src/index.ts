export type ApiSuccess<TData = never> = {
  success: true;
  data?: TData;
  message: string;
};

export type ApiFailure = {
  success: false;
  error: {
    code: string;
    message: string;
  };
};

export type ApiResponse<TData = never> = ApiSuccess<TData> | ApiFailure;

export * from "./admin-access";
export * from "./startups";
