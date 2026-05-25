import { vanillaFade, isInViewport, getParentByClassName, showLog, scrollIntoViewWithOffset } from './modules/tools';
import EgoFormValidator from './modules/ValidationClass';

/**
 * EgoForm - A comprehensive form handling library with validation, multi-step support, and submission management
 *
 * @class EgoForm
 * @description Provides advanced form functionality including validation, multi-step navigation,
 * file handling, and customizable submission with support for various data formats and HTTP methods.
 *
 * @example
 * ```javascript
 * const form = new EgoForm({
 *   element: document.querySelector('#myForm'),
 *   submitType: 'fetch',
 *   submitDataFormat: 'json',
 *   submitUrl: '/api/submit',
 *   onSuccess: (response) => console.log('Success:', response),
 *   onError: (error) => console.error('Error:', error)
 * });
 * ```
 *
 * @example Multi-step form with validation
 * ```javascript
 * const stepForm = new EgoForm({
 *   element: document.querySelector('#stepForm'),
 *   classes: {
 *     requiredField: 'required',
 *     fieldHasError: 'error',
 *     formSubmittingState: 'submitting'
 *   },
 *   customValidations: {
 *     email: [{
 *       name: 'custom-email',
 *       condition: (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value),
 *       message: 'Please enter a valid email address'
 *     }]
 *   },
 *   onStepChange: (from, to) => console.log(`Step changed from ${from} to ${to}`),
 *   onValidationError: (fields) => console.log('Validation errors:', fields)
 * });
 * ```
 *
 * @param {EgoFormOptions} options - Configuration options for the form
 */
export default class EgoForm implements EgoFormInterface {
    form: HTMLFormElement;
    submitBtn: HTMLButtonElement | null;
    classes: EgoFormCSSClassess;
    submitType: EgoFormSubmitType;
    submitMethod: 'GET' | 'POST';
    submitDataFormat: EgoFormDataFormat;
    actionUrl: RequestInfo | URL | null;
    requestHeaders: Record<string, string>;
    fieldGroups: Record<string, string[]> | null;
    extraFields: { name: string, value: string }[];
    serializerIgnoreList: string[];
    validator: any;
    onBeforeStepChange: ((currentStep: string, nextStep: string, instance: EgoForm) => boolean) | null;
    onStepChange: ((currentStep: string, nextStep: string) => void) | null;
    onValidationError: ((fields: string[], instance: EgoForm) => void) | null;
    onSubmitStart: (() => void) | null;
    onSubmitEnd: (() => void) | null;
    onSuccess: ((response: Response) => void) | null;
    onError: ((error: Response | Error) => void) | null;
    onBeforeValidation: ((instance: EgoForm) => void) | null;
    // For backward compatibility 1.8
    onBeforeSubmit: ((instance: EgoForm) => void) | null;
    // For backward compatibility 1.8
    onBeforeSubmission: ((instance: EgoForm) => void) | null;
    onValidityChange: ((isValid: boolean, instance: EgoForm) => void) | null;
    onCurrentStepValidityChange: ((isValid: boolean, step: number, instance: EgoForm) => void) | null;
    currentStep: number;
    currentStepOptional: boolean;
    highestVisitedStep: number;
    stepChanging: boolean;
    disbleStepsTransition: boolean;
    isValid: boolean;
    isCurrentStepValid: boolean;
    hasFile: boolean;
    resetOnSuccess: boolean;
    resetLoaderOnSuccess: boolean;
    scrollOnError: boolean;
    scrollOnErrorOffset: number;
    preventValidation: boolean;
    preventSubmit: boolean;
    preventSubmission: boolean;
    debug: boolean;

    constructor({
        element,
        classes,
        submitType,
        submitDataFormat,
        submitUrl,
        requestHeaders,
        fieldGroups,
        extraFields,
        serializerIgnoreList,
        customValidations,
        customValidationMessages,
        onBeforeStepChange,
        onStepChange,
        onValidationError,
        onSubmitStart,
        onSubmitEnd,
        onSuccess,
        onError,
        onBeforeValidation,
        onBeforeSubmit,
        onBeforeSubmission,
        onValidityChange,
        onCurrentStepValidityChange,
        resetOnSuccess,
        resetLoaderOnSuccess,
        scrollOnError,
        scrollOnErrorOffset,
        preventValidation,
        preventSubmit,
        preventSubmission,
        disbleStepsTransition,
        debug
    }: EgoFormOptions) {
        this.form = element;
        this.submitType = submitType || 'fetch';
        this.submitDataFormat = submitDataFormat || 'formData' // formData - json
        this.requestHeaders = requestHeaders || {};
        this.actionUrl = this.form.getAttribute('action') || submitUrl || null;
        this.submitMethod = (this.form.getAttribute('method') as 'GET' | 'POST' | null) || 'POST';
        this.submitBtn = this.form.querySelector('button[type="submit"]') || null;
        this.classes = {
            requiredField: '--required',
            requiredIfFilledField: '--required-if-filled',
            fieldHasError: '--has-error',
            hiddenErrorMessage: '--hidden',
            formSubmittingState: '--submitting',
            buttonSubmittingState: '--loading',
            clearFieldError: '--clear-error',
            validateOnBlur: '--validate-onblur',
            validateOnInput: '--validate-oninput',
            ...classes
        }
        this.isValid = true;
        this.isCurrentStepValid = true;
        this.validator = new EgoFormValidator({
            customValidations: customValidations || {},
            classes: this.classes,
            customValidationMessages: customValidationMessages || null,
            debug: debug ?? false
        });
        this.onValidationError = onValidationError ?? null;
        this.onBeforeStepChange = onBeforeStepChange ?? null;
        this.onStepChange = onStepChange ?? null;
        this.onSubmitStart = onSubmitStart ?? null;
        this.onSubmitEnd = onSubmitEnd ?? null;
        this.onSuccess = onSuccess ?? null;
        this.onError = onError ?? null;
        this.onBeforeValidation = onBeforeValidation ?? null;
        this.onBeforeSubmit = onBeforeSubmit ?? null;
        this.onBeforeSubmission = onBeforeSubmission ?? null;
        this.onValidityChange = onValidityChange ?? null;
        this.onCurrentStepValidityChange = onCurrentStepValidityChange ?? null;
        this.fieldGroups = fieldGroups ?? null;
        this.extraFields = extraFields ?? [];
        this.hasFile = false;
        this.serializerIgnoreList = serializerIgnoreList || [];
        this.resetOnSuccess = resetOnSuccess ?? true;
        this.resetLoaderOnSuccess = resetLoaderOnSuccess ?? true;
        this.scrollOnError = scrollOnError ?? true;
        this.scrollOnErrorOffset = scrollOnErrorOffset || 0;
        const currentStepElement: HTMLElement | null = this.form.querySelector('.form__step.--active')
        this.currentStep = currentStepElement ? Number(currentStepElement.dataset.step) : 0;
        this.highestVisitedStep = this.currentStep;
        this.currentStepOptional = false;
        this.disbleStepsTransition = disbleStepsTransition ?? false;
        this.stepChanging = false;
        this.preventValidation = preventValidation ?? false;
        this.preventSubmit = preventSubmit ?? false;
        this.preventSubmission = preventSubmission ?? false;
        this.debug = debug ?? false;

        this.declareHandlers();
        if (!this.actionUrl || this.actionUrl === '') throw new Error("The form doesn't have an action attribute or submitUrl wasn't provided.");

        if (this.checkForRequiredFields()) {
            this.setValidity(false);
            this.setCurrentStepValidity(false);
        }

        if (this.debug) showLog('initialized!');
    }

    checkForRequiredFields() {
        const requiredFields = this.form.querySelectorAll(`.${this.classes.requiredField}`);
        return requiredFields.length > 0;
    }

    setValidity(isValid: boolean) {
        if (this.isValid !== isValid) {
            this.isValid = isValid;
            if (typeof this.onValidityChange === 'function') {
                this.onValidityChange(isValid, this);
            }
        }
    }

    setCurrentStepValidity(isValid: boolean) {
        if (this.isCurrentStepValid !== isValid) {
            this.isCurrentStepValid = isValid;
            if (typeof this.onCurrentStepValidityChange === 'function') {
                this.onCurrentStepValidityChange(isValid, this.currentStep, this);
            }
        }
    }

    async validateAllFields(): Promise<boolean> {
        let isValid = true;
        const fieldsToValidate: HTMLElement[] = Array.from(this.form.querySelectorAll<HTMLElement>(`.form__field`));

        for (const field of fieldsToValidate) {
            const fieldValid: boolean = await this.validator.validateField({ field, silent: true });
            if (!fieldValid) {
                isValid = false;
            }
        }

        this.setValidity(isValid);
        return isValid;
    }

    submit() {
        if (typeof this.onBeforeValidation == 'function') this.onBeforeValidation(this);
        // For backward compatibility 1.8
        if (!this.onBeforeValidation && typeof this.onBeforeSubmit == 'function') {
            if (this.debug) showLog('WARNING: onBeforeSubmit will be deprecated in future versions, use onBeforeValidation or onBeforeSubmission instead.');
            this.onBeforeSubmit(this);
        }
        // For backward compatibility 1.8
        if (!this.preventValidation && !this.preventSubmit) {
            if (this.debug) showLog('WARNING: preventSubmit will be deprecated in future versions, use preventValidation or preventSubmission instead.');
            this.resumeValidation();
        }
        // For backward compatibility 1.8
    }

    // For backward compatibility 1.8
    resumeSubmit() { this.resumeValidation(); }
    // For backward compatibility 1.8

    async resumeValidation() {
        if (this.debug) showLog(`submitting using ${this.submitType}!`);

        this.submittingForm({ submitting: true });

        // Validate each required field
        let isCurrentStepValid = true;
        const invalidFields: string[] = [];

        // If multi-step form, only validate fields up to the highest visited step
        let fieldsToValidate: HTMLElement[];
        if (this.currentStep > 0 && this.highestVisitedStep > 0) {
            fieldsToValidate = [];
            for (let step = 1; step <= this.highestVisitedStep; step++) {
                const stepElement = this.form.querySelector(`.form__step[data-step="${step}"]`);
                if (stepElement) {
                    const stepFields = Array.from(stepElement.querySelectorAll<HTMLElement>(`.form__field`));
                    fieldsToValidate.push(...stepFields);
                }
                // Also check for optional step (e.g., "2b")
                const optionalStepElement = this.form.querySelector(`.form__step[data-step="${step}b"]`);
                if (optionalStepElement && optionalStepElement.classList.contains('--active')) {
                    const optionalStepFields = Array.from(optionalStepElement.querySelectorAll<HTMLElement>(`.form__field`));
                    fieldsToValidate.push(...optionalStepFields);
                }
            }
        } else {
            fieldsToValidate = Array.from(this.form.querySelectorAll<HTMLElement>(`.form__field`));
        }

        for (const field of fieldsToValidate) {
            const fieldValid: boolean = await this.validator.validateField({ field });
            if (!fieldValid) {
                const thisControl: EgoFormControl | null = field.querySelector('.form__control');
                if (thisControl) invalidFields.push(thisControl.name);
                isCurrentStepValid = false;
            }
        }

        this.setCurrentStepValidity(isCurrentStepValid);

        // Also validate all fields for full form validity
        await this.validateAllFields();

        if (!this.isCurrentStepValid) {
            if (typeof this.onValidationError === 'function') this.onValidationError(invalidFields, this);
            if (this.debug) showLog(`this fields have failed validation: ${invalidFields.toString().replace(/,/g, ', ')}.`);

            if (this.scrollOnError) {
                const firstInvalidField: HTMLElement | null = this.form.querySelector(`.form__field.${this.classes.fieldHasError}`);
                if (firstInvalidField && !isInViewport({ element: firstInvalidField })) {
                    scrollIntoViewWithOffset(firstInvalidField, this.scrollOnErrorOffset as number || 0);
                }
            }

            this.submittingForm({ submitting: false, force: true });
            this.stepChanging = false;
        }
        else {
            if (typeof this.onBeforeSubmission == 'function') this.onBeforeSubmission(this);
            if (!this.preventSubmission) this.resumeSubmission();
        }
    }

    resumeSubmission() {
        if (this.debug) {
            showLog(`the form was submitted!`);
            showLog(JSON.parse(this.serializeData({ returnFormData: false }) as string), 'data');
            setTimeout(() => {
                this.submittingForm({ submitting: false, force: true });
            }, 1000);
        }
        else {
            if (this.submitType == 'fetch' && this.actionUrl) {
                const body: BodyInit | FormData = this.serializeData({ returnFormData: this.submitDataFormat === 'formData' });

                fetch(this.actionUrl, {
                    method: this.submitMethod,
                    headers: { ...this.requestHeaders },
                    body: body,
                })
                    .then((resp) => {
                        if (resp.status === 200 || resp.status === 201) {
                            if (this.resetOnSuccess) this.reset();
                            if (typeof this.onSuccess == 'function') this.onSuccess(resp);
                        }
                        else {
                            if (typeof this.onError == 'function') this.onError(resp);
                        }
                    })
                    .catch((err) => {
                        if (typeof this.onError == 'function') this.onError(err);
                    })
                    .finally(() => {
                        this.submittingForm({ submitting: false });
                    });
            }
            else if (this.submitType == 'fetch' && !this.actionUrl) {
                throw new Error(`Missing submit URL: When using 'fetch' submitType, specify either the form's 'action' or the 'submitUrl' option.`);
            }
            else {
                this.form.submit();
            }
        }
    }

    submittingForm({ submitting, force = false }: { submitting: boolean, force?: boolean }) {
        let body = document.getElementsByTagName('body').item(0);
        if (submitting) {
            this.form.classList.add(this.classes.formSubmittingState);
            if (this.submitBtn) this.submitBtn.classList.add(this.classes.buttonSubmittingState);
            if (body) body.classList.add('--block');
            if (typeof this.onSubmitStart == 'function') this.onSubmitStart();
        }
        else {
            if (this.resetLoaderOnSuccess || force) {
                this.form.classList.remove(this.classes.formSubmittingState);
                if (this.submitBtn) this.submitBtn.classList.remove(this.classes.buttonSubmittingState);
                if (body) body.classList.remove('--block');
            }
            if (typeof this.onSubmitEnd == 'function') this.onSubmitEnd();
        }
    }

    serializeData({ returnFormData = false }: { returnFormData?: boolean }): BodyInit | FormData {
        const formData: FormData = new FormData(this.form);
        const jsonData: Record<string, any> = {};

        for (const pair of formData) {
            const [fieldName, fieldValue] = pair;

            if (!this.serializerIgnoreList.includes(fieldName)) {
                if (fieldValue instanceof File && !fieldValue.size && !fieldValue.name) {
                    continue;
                } else {
                    if (jsonData.hasOwnProperty(fieldName)) {
                        jsonData[fieldName] = [...jsonData[fieldName], fieldValue];
                    }
                    else jsonData[fieldName] = fieldValue;
                }
            }
        }

        if (this.fieldGroups) {
            for (const groupName in this.fieldGroups) {
                if (Object.hasOwnProperty.call(this.fieldGroups, groupName)) {
                    let group: Record<string, any>[] = [{}];
                    for (const field of this.fieldGroups[groupName]) {
                        group[0][field] = formData.get(field);
                        delete jsonData[field];
                    }
                    jsonData[groupName] = group;
                }
            }
        }

        if (this.extraFields.length) {
            for (const field of this.extraFields) {
                if (field.hasOwnProperty('name') && field.hasOwnProperty('value')) {
                    formData.append(field.name, field.value);
                    jsonData[field.name] = field.value;
                }
            }
        }

        return returnFormData ? formData : JSON.stringify(jsonData);
    }

    reset() {
        this.form.reset();
        this.form.querySelectorAll('.form__field').forEach(field =>
            field.classList.remove('--filled', `${this.classes.fieldHasError}`)
        );
        this.form.querySelectorAll('.form__control').forEach(field =>
            field.setAttribute('aria-invalid', 'false')
        );
        if (this.currentStep) {
            this.highestVisitedStep = 1;
            this.changeStep({ step: 1 });
        }
    }

    async changeStep({ step }: { step: 'next' | 'prev' | 'optional' | number }) {
        if (!this.stepChanging) {
            const current: string = this.currentStepOptional ? this.currentStep.toString() + 'b' : this.currentStep.toString(),
                currentElement: HTMLElement | null = this.form.querySelector('[data-step="' + current + '"]'),
                requiredFields: NodeListOf<HTMLElement> | undefined = currentElement?.querySelectorAll(`.${this.classes.requiredField}`),
                requiredIfFilledFields: NodeListOf<HTMLElement> | undefined = currentElement?.querySelectorAll(`.${this.classes.requiredIfFilledField}`),
                nextStepNumber: number | string = step === 'next' ?
                    this.currentStep + 1
                    : step === 'prev' && !this.currentStepOptional ?
                        this.currentStep - 1
                        : step === 'optional' ?
                            this.currentStep + 'b'
                            : typeof step === 'number' ?
                                step
                                : this.currentStep,
                nextElement: HTMLElement | null = this.form.querySelector('[data-step="' + nextStepNumber + '"]');

            if (this.currentStep !== nextStepNumber || this.currentStepOptional) {
                this.stepChanging = true;
                let isValid = true;
                const invalidFields: string[] = [];

                // Validate each required field
                if ((requiredFields || requiredIfFilledFields) && (step === 'next' || step === 'optional')) {
                    if (requiredFields) {
                        for (const field of Array.from(requiredFields)) {
                            if (!(await this.validator.validateField({ field }))) {
                                isValid = false;
                                const control: EgoFormControl | null = field.querySelector('.form__control');
                                invalidFields.push(control?.getAttribute('name') as string);
                            }
                        }
                    }
                    if (requiredIfFilledFields) {
                        for (const field of Array.from(requiredIfFilledFields)) {
                            const control: EgoFormControl | null = field.querySelector('.form__control');
                            if (control?.value) {
                                if (!(await this.validator.validateField({ field }))) {
                                    isValid = false;
                                    invalidFields.push(control?.getAttribute('name') as string);
                                }
                            }
                        }
                    }
                }

                this.setCurrentStepValidity(isValid);

                // Also validate all fields to update full form validity
                await this.validateAllFields();

                if (!isValid) {
                    this.stepChanging = false;
                    if (typeof this.onValidationError === 'function') this.onValidationError(invalidFields, this);
                }
                else if (currentElement && nextElement) {
                    if (typeof this.onBeforeStepChange === 'function') {
                        const result = this.onBeforeStepChange(current.toString(), nextStepNumber.toString(), this);
                        if (result === false) {
                            this.stepChanging = false;
                            return;
                        }
                    }

                    const resumeNextStep = () => {
                        nextElement.classList.add('--active');
                        this.stepChanging = false;
                        this.currentStepOptional = step === 'optional';
                        this.currentStep = parseInt(nextStepNumber as string);

                        // Update highest visited step when moving forward
                        if ((step === 'next' || step === 'optional') && this.currentStep > this.highestVisitedStep) {
                            this.highestVisitedStep = this.currentStep;
                        }

                        if (typeof this.onStepChange == 'function') this.onStepChange(current.toString(), nextStepNumber.toString());
                    }

                    if (this.disbleStepsTransition) {
                        currentElement.classList.remove('--active');
                        resumeNextStep();
                    } else {
                        vanillaFade({
                            element: currentElement,
                            enter: false,
                            time: 200,
                            displayType: 'flex',
                            callback: () => {
                                currentElement.classList.remove('--active');
                                vanillaFade({
                                    element: nextElement,
                                    enter: true,
                                    time: 200,
                                    displayType: 'flex',
                                    callback: resumeNextStep
                                });
                            }
                        });
                    }
                }
            }
        }
    }

    nextStep() {
        return this.changeStep({ step: 'next' });
    }

    optionalStep() {
        return this.changeStep({ step: 'optional' });
    }

    prevStep() {
        return this.changeStep({ step: 'prev' });
    }

    isControlFilled({ control }: { control: EgoFormControl }) {
        let parent: HTMLElement | null = control.parentElement;
        if (parent) {
            if (control.value !== '') {
                parent.classList.add('--filled');
            } else {
                parent.classList.remove('--filled');
            }
        }
    }

    filterNumber({ value, ignoreList = [] }: { value: string | number, ignoreList?: string[] }): string {
        const ignore: string = ignoreList.join('');
        const reg: RegExp = new RegExp("[^" + ignore + "0-9]", "g");
        return value.toString().replace(reg, '');
    }

    filterFormattedQuantity({
        num,
        thousands = '.',
        decimals = ',',
        decimalSteps
    }: {
        num: string | number,
        thousands?: string,
        decimals?: string,
        decimalSteps?: number
    }): string {
        const sliced: string[] = decimals ? num.toString().trim().split(decimals) : [num.toString()];
        const reg: RegExp = new RegExp(/\B(?=(\d{3})+(?!\d))/g);
        const root: string = sliced[0].replace(reg, thousands);

        let fullNumber: string = '';
        if (decimalSteps && decimalSteps > 0 && sliced[1] && sliced[1].length) {
            fullNumber = root + decimals + sliced[1].slice(0, decimalSteps);
        }
        else fullNumber = root;

        return fullNumber;
    }

    filterMoneyAmount({
        num,
        currency = '$',
        thousands = '.',
        decimals = ',',
        decimalSteps
    }: {
        num: string | number,
        currency?: string,
        thousands?: string,
        decimals?: string,
        decimalSteps?: number
    }): string {
        if (!num || num == currency) return '';
        let result: string = this.filterNumber({ value: num, ignoreList: [decimals || ''] });
        result = this.filterFormattedQuantity({ num: result, thousands, decimals, decimalSteps });
        return `${currency} ${result}`;
    }

    filterPhoneNumber({ number }: { number: string }): string {
        let reg = new RegExp(/[^\d+\-() ]*/g);
        return number.replace(reg, '').trim();
    }

    togglePasswordVisibility({ btn }: { btn: HTMLElement }) {
        if (this.debug) showLog('Password visibility toggled!');
        const input: HTMLInputElement | null | undefined = btn?.parentElement?.querySelector('.form__control');
        if (input) {
            const type: 'password' | 'text' = input.getAttribute('type') === 'password' ? 'text' : 'password';
            input.setAttribute('type', type);
            btn.classList.toggle('--hide');
        }
    }

    declareHandlers(isRefresh: boolean = false) {
        const self: EgoForm = this;

        if (this.submitBtn) {
            if (!isRefresh) {
                this.submitBtn.addEventListener('click', function (e: Event) {
                    e.preventDefault();
                    self.submit();
                });
            }
        }
        else {
            throw new Error(`There's no submit button in this form "${this.form.id}".`);
        }

        this.validator.realTimeValidations({ form: this.form });

        // OnBlur validation
        this.form.querySelectorAll<HTMLElement>(`.form__field.${this.classes.validateOnBlur}`)
            .forEach(field => {
                field.querySelector('.form__control')?.addEventListener('blur', async () => {
                    await this.validator.validateField({ field });
                    // Re-validate all fields to update full form validity
                    await this.validateAllFields();
                });
            });

        // OnInput validation
        this.form.querySelectorAll<HTMLElement>(`.form__field.${this.classes.validateOnInput}`)
            .forEach(field => {
                const control: EgoFormControl | null = field.querySelector('.form__control');
                const eventFunction = async () => {
                    const fieldValid: boolean = await this.validator.validateField({ field });
                    if (fieldValid) this.validator.clearControlError({ control });
                }
                control?.addEventListener('input', eventFunction);
            });

        if (!isRefresh) {
            this.form.querySelectorAll('.form__next-step').forEach((element: Element) => {
                element.addEventListener('click', self.nextStep.bind(self));
            });

            this.form.querySelectorAll('.form__optional-step').forEach((element: Element) => {
                element.addEventListener('click', self.optionalStep.bind(self));
            });

            this.form.querySelectorAll('.form__prev-step').forEach((element: Element) => {
                element.addEventListener('click', self.prevStep.bind(self));
            });
        }

        this.form.querySelectorAll<EgoFormControl>('.form__control')
            .forEach(element => {
                this.isControlFilled({ control: element });

                element.addEventListener('keyup', () => {
                    this.isControlFilled({ control: element });
                });
                element.addEventListener('change', () => {
                    this.isControlFilled({ control: element });
                });
            });

        this.form.querySelectorAll<EgoFormControl>('.form__control')
            .forEach(control => {
                control.addEventListener('focus', () => {
                    this.validator.clearControlError({ control });
                });
            });

        this.form.querySelectorAll<HTMLElement>('.' + this.classes.clearFieldError)
            .forEach(element => {
                element.addEventListener('click', () => {
                    const field: HTMLElement | null = getParentByClassName({ element, className: 'form__field' });
                    if (field) self.validator.clearControlError({ control: field.querySelector('.form__control') });
                });
            });

        // Filter number input
        this.form.querySelectorAll<EgoFormControl>('.form__field.--number input')
            .forEach(element => {
                const mainClass: EgoForm = this;
                const field: HTMLElement | null = getParentByClassName({ element: element, className: 'form__field' });
                const thousandsSep: string = field && field.dataset.thousandsSeparator ? field.dataset.thousandsSeparator : '';
                const decimalsSep: string = field && field.dataset.decimalSeparator ? field.dataset.decimalSeparator : '';
                const decimals: string = field && field.dataset.decimals ? field.dataset.decimals : '';

                function resetNumberField() {
                    element.value = mainClass.filterNumber({ value: element.value, ignoreList: [decimalsSep] });
                }

                element.addEventListener('focus', resetNumberField);
                element.addEventListener('input', resetNumberField);
                element.addEventListener('paste', resetNumberField);
                element.addEventListener('blur', () => {
                    element.value = (thousandsSep) ?
                        mainClass.filterFormattedQuantity({ num: element.value, thousands: thousandsSep, decimals: decimalsSep, decimalSteps: parseInt(decimals) })
                        :
                        mainClass.filterNumber({ value: element.value });
                });

                if (element.value) {
                    element.value = (thousandsSep) ?
                        mainClass.filterFormattedQuantity({ num: element.value, thousands: thousandsSep, decimals: decimalsSep, decimalSteps: parseInt(decimals) })
                        : mainClass.filterNumber({ value: element.value });
                }
            });

        // Filter money input
        this.form.querySelectorAll<EgoFormControl>('.form__field.--money-amount input')
            .forEach(element => {
                const mainClass: EgoForm = this;
                const field: HTMLElement | null = getParentByClassName({ element: element, className: 'form__field' });
                const currency: string = field && field.dataset.currency ? field.dataset.currency : '$';
                const thousandsSep: string = field && field.dataset.thousandsSeparator ? field.dataset.thousandsSeparator : '.';
                const decimalsSep: string = field && field.dataset.decimalSeparator ? field.dataset.decimalSeparator : '';
                const decimals: string = field && field.dataset.decimals ? field.dataset.decimals : '';

                function resetMoneyField() {
                    element.value = mainClass.filterNumber({ value: element.value, ignoreList: [decimalsSep] });
                }

                element.addEventListener('focus', resetMoneyField);
                element.addEventListener('input', resetMoneyField);
                element.addEventListener('paste', resetMoneyField);
                element.addEventListener('blur', () => {
                    element.value = this.filterMoneyAmount({
                        num: element.value,
                        currency,
                        thousands: thousandsSep,
                        decimals: decimalsSep,
                        decimalSteps: parseInt(decimals)
                    });
                });

                if (element.value) {
                    element.value = mainClass.filterMoneyAmount({
                        num: element.value,
                        currency,
                        thousands: thousandsSep,
                        decimals: decimalsSep,
                        decimalSteps: parseInt(decimals)
                    });
                }
            });

        // Filter phone input
        this.form.querySelectorAll<EgoFormControl>('.form__field.--phone input')
            .forEach(element => {
                element.addEventListener('input', () => {
                    element.value = this.filterPhoneNumber({ number: element.value });
                });
                element.addEventListener('paste', () => {
                    element.value = this.filterPhoneNumber({ number: element.value });
                });

                if (element.value) {
                    element.value = this.filterPhoneNumber({ number: element.value });
                }
            });

        this.form.querySelectorAll<HTMLElement>('.form__toggle-password-visibility')
            .forEach(btn => {
                btn.addEventListener('click', () => this.togglePasswordVisibility({ btn }));
            });
    }

    refresh() {
        this.declareHandlers(true);
    }
}