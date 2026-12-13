@extends('errors::minimal', ['status' => 401])
@section('title', 'Autentikasi Diperlukan')
@section('message', 'Anda memerlukan otorisasi yang sah untuk mengakses halaman ini. Seluruh halaman publik tetap dapat diakses bebas.')
