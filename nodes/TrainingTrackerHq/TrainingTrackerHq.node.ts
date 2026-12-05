import type {
	IDataObject,
	IExecuteFunctions,
	IHttpRequestOptions,
	ILoadOptionsFunctions,
	INode,
	INodeExecutionData,
	INodePropertyOptions,
	INodeType,
	INodeTypeDescription,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError, NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';

const BASE_URL = 'https://trainingtrackerhq.com/api/v1';

interface ApiListResponse {
	data?: IDataObject[];
	meta?: {
		nextCursor?: string | null;
	};
}

function normalizeDate(node: INode, value: string, label: string, itemIndex: number): string {
	const trimmed = value.trim();
	const isoPrefix = /^(\d{4}-\d{2}-\d{2})/.exec(trimmed);
	if (isoPrefix) {
		return isoPrefix[1];
	}
	const parsed = new Date(trimmed);
	if (!Number.isNaN(parsed.getTime())) {
		return parsed.toISOString().slice(0, 10);
	}
	throw new NodeOperationError(node, `${label} must be a valid date in YYYY-MM-DD format`, {
		itemIndex,
	});
}

async function fetchPaginated(
	context: IExecuteFunctions | ILoadOptionsFunctions,
	path: string,
	baseQs: IDataObject,
	returnAll: boolean,
	limit: number,
): Promise<IDataObject[]> {
	const collected: IDataObject[] = [];
	let cursor: string | undefined;
	const maxPages = 50;

	for (let page = 0; page < maxPages; page += 1) {
		const pageLimit = returnAll ? 100 : Math.min(100, Math.max(1, limit - collected.length));
		const qs: IDataObject = {
			...baseQs,
			limit: pageLimit,
		};
		if (cursor) {
			qs.cursor = cursor;
		}

		const options: IHttpRequestOptions = {
			method: 'GET',
			url: `${BASE_URL}${path}`,
			qs,
			json: true,
		};

		const response = (await context.helpers.httpRequestWithAuthentication.call(
			context,
			'trainingTrackerHqApi',
			options,
		)) as ApiListResponse;

		const rows = Array.isArray(response.data) ? response.data : [];
		collected.push(...rows);

		if (!returnAll && collected.length >= limit) {
			return collected.slice(0, limit);
		}

		const nextCursor = response.meta?.nextCursor ?? undefined;
		if (!nextCursor) {
			break;
		}
		cursor = nextCursor;
	}

	return returnAll ? collected : collected.slice(0, limit);
}

export class TrainingTrackerHq implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'TrainingTrackerHQ',
		name: 'trainingTrackerHq',
		icon: {
			light: 'file:trainingtrackerhq.svg',
			dark: 'file:trainingtrackerhq.dark.svg',
		},
		group: ['transform'],
		version: 1,
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description:
			'Track expiring employee certifications, look up employees, and log training completions in TrainingTrackerHQ',
		defaults: {
			name: 'TrainingTrackerHQ',
		},
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		usableAsTool: true,
		credentials: [
			{
				name: 'trainingTrackerHqApi',
				required: true,
			},
		],
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{
						name: 'Employee',
						value: 'employee',
					},
					{
						name: 'Expiring Certification',
						value: 'expiringCertification',
					},
					{
						name: 'Training Completion',
						value: 'trainingCompletion',
					},
					{
						name: 'Training Item',
						value: 'trainingItem',
					},
				],
				default: 'expiringCertification',
			},

			// Operations: Expiring Certification
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: {
					show: {
						resource: ['expiringCertification'],
					},
				},
				options: [
					{
						name: 'Get Many',
						value: 'getAll',
						description: 'List approved training records expiring within a lead-time window',
						action: 'Get many expiring certifications',
					},
				],
				default: 'getAll',
			},

			// Operations: Training Completion
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: {
					show: {
						resource: ['trainingCompletion'],
					},
				},
				options: [
					{
						name: 'Create',
						value: 'create',
						description: 'Log an approved training completion for an employee',
						action: 'Log a training completion',
					},
				],
				default: 'create',
			},

			// Operations: Employee
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: {
					show: {
						resource: ['employee'],
					},
				},
				options: [
					{
						name: 'Find by Email',
						value: 'findByEmail',
						description: 'Look up an employee by exact email address',
						action: 'Find an employee by email',
					},
					{
						name: 'Get Many',
						value: 'getAll',
						description: 'List employees in your workspace',
						action: 'Get many employees',
					},
				],
				default: 'findByEmail',
			},

			// Operations: Training Item
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: {
					show: {
						resource: ['trainingItem'],
					},
				},
				options: [
					{
						name: 'Get Many',
						value: 'getAll',
						description: 'List training items configured in your workspace',
						action: 'Get many training items',
					},
				],
				default: 'getAll',
			},

			// Expiring Certification -> Get Many fields
			{
				displayName: 'Lead Time (Days)',
				name: 'days',
				type: 'number',
				typeOptions: {
					minValue: 1,
					maxValue: 365,
				},
				default: 30,
				description: 'Number of days ahead to check for expiring certifications (1 to 365)',
				displayOptions: {
					show: {
						resource: ['expiringCertification'],
						operation: ['getAll'],
					},
				},
			},
			{
				displayName: 'Include Already Expired',
				name: 'includeExpired',
				type: 'boolean',
				default: false,
				description:
					'Whether to also include approved certifications that have already expired and have not been renewed',
				displayOptions: {
					show: {
						resource: ['expiringCertification'],
						operation: ['getAll'],
					},
				},
			},

			// Employee -> Find by Email fields
			{
				displayName: 'Employee Email',
				name: 'email',
				type: 'string',
				placeholder: 'maria.chen@example.com',
				required: true,
				default: '',
				description: 'Exact email address of the employee to look up (case-insensitive)',
				displayOptions: {
					show: {
						resource: ['employee'],
						operation: ['findByEmail'],
					},
				},
			},
			{
				displayName: 'Include Inactive Employees',
				name: 'includeInactive',
				type: 'boolean',
				default: false,
				description: 'Whether to include inactive employees in the lookup',
				displayOptions: {
					show: {
						resource: ['employee'],
						operation: ['findByEmail'],
					},
				},
			},

			// Employee -> Get Many filter
			{
				displayName: 'Active Only',
				name: 'activeOnly',
				type: 'boolean',
				default: true,
				description: 'Whether to return only active employees',
				displayOptions: {
					show: {
						resource: ['employee'],
						operation: ['getAll'],
					},
				},
			},

			// Training Item -> Get Many filter
			{
				displayName: 'Active Only',
				name: 'activeItemsOnly',
				type: 'boolean',
				default: true,
				description: 'Whether to return only active training items',
				displayOptions: {
					show: {
						resource: ['trainingItem'],
						operation: ['getAll'],
					},
				},
			},

			// Shared Return All & Limit fields for Get Many operations
			{
				displayName: 'Return All',
				name: 'returnAll',
				type: 'boolean',
				default: false,
				description: 'Whether to return all results or only up to a given limit',
				displayOptions: {
					show: {
						operation: ['getAll'],
					},
				},
			},
			{
				displayName: 'Limit',
				name: 'limit',
				type: 'number',
				typeOptions: {
					minValue: 1,
					maxValue: 100,
				},
				default: 50,
				description: 'Max number of results to return',
				displayOptions: {
					show: {
						operation: ['getAll'],
						returnAll: [false],
					},
				},
			},

			// Training Completion -> Create fields
			{
				displayName: 'Identify Employee By',
				name: 'employeeLookup',
				type: 'options',
				options: [
					{
						name: 'Email',
						value: 'email',
					},
					{
						name: 'Employee ID',
						value: 'id',
					},
				],
				default: 'email',
				displayOptions: {
					show: {
						resource: ['trainingCompletion'],
						operation: ['create'],
					},
				},
			},
			{
				displayName: 'Employee Email',
				name: 'employeeEmail',
				type: 'string',
				placeholder: 'maria.chen@example.com',
				required: true,
				default: '',
				description: 'Email address of an active employee (matched case-insensitively)',
				displayOptions: {
					show: {
						resource: ['trainingCompletion'],
						operation: ['create'],
						employeeLookup: ['email'],
					},
				},
			},
			{
				displayName: 'Employee ID',
				name: 'employeeId',
				type: 'string',
				required: true,
				default: '',
				description: 'TrainingTrackerHQ UUID of the active employee',
				displayOptions: {
					show: {
						resource: ['trainingCompletion'],
						operation: ['create'],
						employeeLookup: ['id'],
					},
				},
			},
			{
				displayName: 'Identify Training Item By',
				name: 'trainingItemLookup',
				type: 'options',
				options: [
					{
						name: 'From List',
						value: 'list',
					},
					{
						name: 'Name',
						value: 'name',
					},
					{
						name: 'ID',
						value: 'id',
					},
				],
				default: 'list',
				displayOptions: {
					show: {
						resource: ['trainingCompletion'],
						operation: ['create'],
					},
				},
			},
			{
				displayName: 'Training Item Name or ID',
				name: 'trainingItemIdFromList',
				type: 'options',
				typeOptions: {
					loadOptionsMethod: 'getActiveTrainingItems',
				},
				required: true,
				default: '',
				description:
					'Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>',
				displayOptions: {
					show: {
						resource: ['trainingCompletion'],
						operation: ['create'],
						trainingItemLookup: ['list'],
					},
				},
			},
			{
				displayName: 'Training Item Name',
				name: 'trainingItemName',
				type: 'string',
				required: true,
				default: '',
				description: 'Exact name of an active training item (matched case-insensitively)',
				displayOptions: {
					show: {
						resource: ['trainingCompletion'],
						operation: ['create'],
						trainingItemLookup: ['name'],
					},
				},
			},
			{
				displayName: 'Training Item ID',
				name: 'trainingItemId',
				type: 'string',
				required: true,
				default: '',
				description: 'TrainingTrackerHQ UUID of the active training item',
				displayOptions: {
					show: {
						resource: ['trainingCompletion'],
						operation: ['create'],
						trainingItemLookup: ['id'],
					},
				},
			},
			{
				displayName: 'Completion Date',
				name: 'completedOn',
				type: 'string',
				placeholder: '2026-12-04',
				required: true,
				default: '',
				description:
					'Completion date in YYYY-MM-DD format (ISO timestamps are automatically shortened to YYYY-MM-DD)',
				displayOptions: {
					show: {
						resource: ['trainingCompletion'],
						operation: ['create'],
					},
				},
			},
			{
				displayName: 'Additional Fields',
				name: 'additionalFields',
				type: 'collection',
				placeholder: 'Add Field',
				default: {},
				displayOptions: {
					show: {
						resource: ['trainingCompletion'],
						operation: ['create'],
					},
				},
				options: [
					{
						displayName: 'Certificate ID',
						name: 'certificateId',
						type: 'string',
						default: '',
						description: 'Certificate or license number issued for this completion',
					},
					{
						displayName: 'Expiry Date',
						name: 'expiresOn',
						type: 'string',
						placeholder: '2027-12-04',
						default: '',
						description: 'Expiry date in YYYY-MM-DD format (must be on or after Completion Date)',
					},
					{
						displayName: 'Idempotency Request ID',
						name: 'requestId',
						type: 'string',
						default: '',
						description:
							'Unique ID (e.g. form response ID) so retried runs return the existing record instead of creating duplicates',
					},
					{
						displayName: 'Notes',
						name: 'notes',
						type: 'string',
						default: '',
						description: 'Optional notes stored on the training record (up to 2,000 characters)',
					},
					{
						displayName: 'Score',
						name: 'score',
						type: 'string',
						default: '',
						description: 'Exam score or grade (for example, 98% or Pass)',
					},
					{
						displayName: 'Training Hours',
						name: 'trainingHours',
						type: 'number',
						typeOptions: {
							minValue: 0,
							maxValue: 10000,
						},
						default: 0,
						description: 'Training duration in hours (0 to 10,000)',
					},
					{
						displayName: 'Training Provider',
						name: 'provider',
						type: 'string',
						default: '',
						description: 'Organization or instructor that issued the training',
					},
				],
			},
		],
	};

	methods = {
		loadOptions: {
			async getActiveTrainingItems(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
				const items = await fetchPaginated(this, '/programs', {}, true, 500);
				return items
					.filter((item) => item.active === 1 || item.active === true)
					.map((item) => ({
						name: String(item.name ?? item.id),
						value: String(item.id),
					}));
			},
		},
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];

		for (let i = 0; i < items.length; i += 1) {
			try {
				const resource = this.getNodeParameter('resource', i) as string;
				const operation = this.getNodeParameter('operation', i) as string;

				if (resource === 'expiringCertification' && operation === 'getAll') {
					const days = this.getNodeParameter('days', i) as number;
					const includeExpired = this.getNodeParameter('includeExpired', i) as boolean;
					const returnAll = this.getNodeParameter('returnAll', i) as boolean;
					const limit = returnAll ? 100 : (this.getNodeParameter('limit', i) as number);

					const rows = await fetchPaginated(
						this,
						'/records/expiring',
						{
							days,
							includeExpired: includeExpired ? 'true' : 'false',
						},
						returnAll,
						limit,
					);

					for (const row of rows) {
						returnData.push({ json: row, pairedItem: { item: i } });
					}
				} else if (resource === 'employee' && operation === 'findByEmail') {
					const email = (this.getNodeParameter('email', i) as string).trim();
					const includeInactive = this.getNodeParameter('includeInactive', i) as boolean;
					const qs: IDataObject = { email, limit: 10 };
					if (!includeInactive) {
						qs.active = 'true';
					}

					const response = (await this.helpers.httpRequestWithAuthentication.call(
						this,
						'trainingTrackerHqApi',
						{
							method: 'GET',
							url: `${BASE_URL}/people`,
							qs,
							json: true,
						},
					)) as ApiListResponse;

					const rows = Array.isArray(response.data) ? response.data : [];
					for (const row of rows) {
						returnData.push({ json: row, pairedItem: { item: i } });
					}
				} else if (resource === 'employee' && operation === 'getAll') {
					const activeOnly = this.getNodeParameter('activeOnly', i) as boolean;
					const returnAll = this.getNodeParameter('returnAll', i) as boolean;
					const limit = returnAll ? 100 : (this.getNodeParameter('limit', i) as number);
					const qs: IDataObject = activeOnly ? { active: 'true' } : {};

					const rows = await fetchPaginated(this, '/people', qs, returnAll, limit);
					for (const row of rows) {
						returnData.push({ json: row, pairedItem: { item: i } });
					}
				} else if (resource === 'trainingItem' && operation === 'getAll') {
					const activeItemsOnly = this.getNodeParameter('activeItemsOnly', i) as boolean;
					const returnAll = this.getNodeParameter('returnAll', i) as boolean;
					const limit = returnAll ? 100 : (this.getNodeParameter('limit', i) as number);

					const rows = await fetchPaginated(this, '/programs', {}, returnAll || activeItemsOnly, limit);
					const filtered = activeItemsOnly
						? rows.filter((row) => row.active === 1 || row.active === true)
						: rows;
					const finalRows = returnAll ? filtered : filtered.slice(0, limit);

					for (const row of finalRows) {
						returnData.push({ json: row, pairedItem: { item: i } });
					}
				} else if (resource === 'trainingCompletion' && operation === 'create') {
					const employeeLookup = this.getNodeParameter('employeeLookup', i) as string;
					const trainingItemLookup = this.getNodeParameter('trainingItemLookup', i) as string;
					const completedOnRaw = this.getNodeParameter('completedOn', i) as string;
					const additionalFields = this.getNodeParameter('additionalFields', i, {}) as IDataObject;

					const completedOn = normalizeDate(this.getNode(), completedOnRaw, 'Completion Date', i);
					const body: IDataObject = { completedOn };

					if (employeeLookup === 'id') {
						body.employeeId = (this.getNodeParameter('employeeId', i) as string).trim();
					} else {
						body.employeeEmail = (this.getNodeParameter('employeeEmail', i) as string).trim();
					}

					if (trainingItemLookup === 'list') {
						body.trainingItemId = (
							this.getNodeParameter('trainingItemIdFromList', i) as string
						).trim();
					} else if (trainingItemLookup === 'id') {
						body.trainingItemId = (this.getNodeParameter('trainingItemId', i) as string).trim();
					} else {
						body.trainingItemName = (this.getNodeParameter('trainingItemName', i) as string).trim();
					}

					if (typeof additionalFields.expiresOn === 'string' && additionalFields.expiresOn.trim()) {
						const expiresOn = normalizeDate(
							this.getNode(),
							additionalFields.expiresOn,
							'Expiry Date',
							i,
						);
						if (expiresOn < completedOn) {
							throw new NodeOperationError(
								this.getNode(),
								'Expiry Date must be on or after Completion Date',
								{ itemIndex: i },
							);
						}
						body.expiresOn = expiresOn;
					}

					for (const key of ['certificateId', 'provider', 'score', 'notes', 'requestId'] as const) {
						const val = additionalFields[key];
						if (typeof val === 'string' && val.trim()) {
							body[key] = val.trim();
						}
					}

					if (
						additionalFields.trainingHours !== undefined &&
						additionalFields.trainingHours !== ''
					) {
						body.trainingHours = Number(additionalFields.trainingHours);
					}

					const response = (await this.helpers.httpRequestWithAuthentication.call(
						this,
						'trainingTrackerHqApi',
						{
							method: 'POST',
							url: `${BASE_URL}/records`,
							body,
							json: true,
						},
					)) as { data?: IDataObject; replayed?: boolean };

					returnData.push({
						json: {
							...(response.data ?? {}),
							replayed: Boolean(response.replayed),
						},
						pairedItem: { item: i },
					});
				} else {
					throw new NodeOperationError(
						this.getNode(),
						`Unsupported resource/operation: ${resource}/${operation}`,
						{ itemIndex: i },
					);
				}
			} catch (error) {
				if (this.continueOnFail()) {
					returnData.push({
						json: {
							error: error instanceof Error ? error.message : String(error),
						},
						pairedItem: { item: i },
					});
					continue;
				}
				if (error instanceof NodeOperationError) {
					throw new NodeOperationError(this.getNode(), error.message, { itemIndex: i });
				}
				throw new NodeApiError(this.getNode(), error as JsonObject, { itemIndex: i });
			}
		}

		return [returnData];
	}
}
